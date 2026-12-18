"""Phone-only narration: edge-tts voice with the same timeline/mix format as generate_audio.py.

Usage: python scripts/narrate_local.py case_story_tulsa.json
"""
import asyncio
import json
import subprocess
import sys
from pathlib import Path

import edge_tts
import imageio_ffmpeg
import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).parent))
from generate_audio import MIX_SR, make_scene_words


async def synth(text, voice, out_mp3):
    await edge_tts.Communicate(text, voice).save(str(out_mp3))


def main():
    story_path = Path(sys.argv[1] if len(sys.argv) > 1 else "case_story.json")
    root = Path(__file__).resolve().parents[1]
    story = json.loads((root / story_path).read_text(encoding="utf-8"))
    out_dir = root / "build"
    out_dir.mkdir(parents=True, exist_ok=True)
    tts_dir = out_dir / "tts"
    tts_dir.mkdir(exist_ok=True)
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    voice = story.get("edge_voice", "en-US-ChristopherNeural")

    voice_chunks, scenes_meta, words_all = [], [], []
    cursor = 0.0
    for idx, sc in enumerate(story["scenes"]):
        mp3 = tts_dir / f"{sc['id']}.mp3"
        wav = tts_dir / f"{sc['id']}.wav"
        asyncio.run(synth(sc["text"], voice, mp3))
        subprocess.run(
            [ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-i", str(mp3), "-ar", str(MIX_SR), "-ac", "1", str(wav)],
            check=True,
        )
        audio, _ = sf.read(str(wav), dtype="float32")
        audio = np.asarray(audio, dtype=np.float32)

        lead_pad = int(MIX_SR * 0.42)
        spoken_dur = len(audio) / MIX_SR
        target_dur = max(float(sc["min_dur"]), spoken_dur + 1.05)
        seg = np.zeros(int(round(target_dur * MIX_SR)), dtype=np.float32)
        end_copy = min(len(seg), lead_pad + len(audio))
        seg[lead_pad:end_copy] = audio[: end_copy - lead_pad]

        t_spoken_start = cursor + lead_pad / MIX_SR
        t_spoken_end = cursor + end_copy / MIX_SR
        scene_words = make_scene_words(sc["text"], t_spoken_start, t_spoken_end)
        words_all.extend(scene_words)

        # time each narration beat against its words, same as generate_audio.py
        beats = []
        wi = 0
        for b in sc.get("beats", []):
            n = len(str(b.get("line", "")).split())
            if n == 0 or wi >= len(scene_words):
                continue
            beats.append({
                **b,
                "start": round(scene_words[wi]["s"], 3),
                "end": round(scene_words[min(wi + n - 1, len(scene_words) - 1)]["e"], 3),
            })
            wi += n

        scenes_meta.append({
            **{k: v for k, v in sc.items() if k not in ("text", "beats")},
            "beats": beats,
            "index": idx,
            "start": round(cursor, 3),
            "end": round(cursor + target_dur, 3),
            "duration": round(target_dur, 3),
            "frames": int(round(target_dur * story["fps"])),
        })
        voice_chunks.append(seg)
        cursor += target_dur

    voice = np.concatenate(voice_chunks)
    total_dur = len(voice) / MIX_SR
    raw_wav = out_dir / "mix_raw.wav"
    final_wav = out_dir / "mix.wav"
    sf.write(str(raw_wav), voice, MIX_SR)
    subprocess.run(
        [
            ffmpeg, "-hide_banner", "-loglevel", "error", "-y",
            "-i", str(raw_wav), "-af", "loudnorm=I=-14:TP=-1.2:LRA=7",
            "-ar", str(MIX_SR), "-ac", "2", str(final_wav),
        ],
        check=True,
    )

    timeline = {
        "title": story["title"],
        "case_tag": story["case_tag"],
        "setting": story.get("setting", "modern"),
        "cast": story.get("cast", {}),
        "fps": story["fps"],
        "width": story["width"],
        "height": story["height"],
        "duration": round(total_dur, 3),
        "total_frames": sum(s["frames"] for s in scenes_meta),
        "scenes": scenes_meta,
        "words": words_all,
    }
    (out_dir / "timeline.json").write_text(json.dumps(timeline, indent=2), encoding="utf-8")
    print(f"Generated {final_wav} ({total_dur:.2f}s, {timeline['total_frames']} frames)")


if __name__ == "__main__":
    main()
