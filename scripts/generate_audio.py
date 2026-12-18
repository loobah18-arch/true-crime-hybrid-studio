"""Generate free Kokoro narration (local-3d-shorts-engine voice & pacing) + police radio/chase foley."""
import json
import math
import subprocess
import sys
import urllib.request
from pathlib import Path

import imageio_ffmpeg
import numpy as np
import soundfile as sf

CACHE = Path.home() / ".cache" / "portrait-voice"
BASE = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"
FILES = ["kokoro-v1.0.onnx", "voices-v1.0.bin"]
MIX_SR = 48000


def ensure_kokoro():
    CACHE.mkdir(parents=True, exist_ok=True)
    for name in FILES:
        dest = CACHE / name
        if not dest.is_file() or dest.stat().st_size < 1_000_000:
            print(f"Downloading {name}...", flush=True)
            part = dest.with_suffix(".part")
            urllib.request.urlretrieve(BASE + name, part)
            part.replace(dest)
    from kokoro_onnx import Kokoro
    return Kokoro(str(CACHE / "kokoro-v1.0.onnx"), str(CACHE / "voices-v1.0.bin"))


def radio_beep(sr, freq=1420.0, dur=0.07, amp=0.14):
    n = int(sr * dur)
    t = np.arange(n) / sr
    env = np.minimum(t / 0.008, 1.0) * np.minimum((dur - t) / 0.012, 1.0)
    return amp * env * np.sin(2 * np.pi * freq * t)


def radio_squelch(sr, rng, dur=0.09, amp=0.07):
    n = int(sr * dur)
    noise = rng.standard_normal(n).astype(np.float32)
    hp = np.diff(noise, prepend=0.0)
    return amp * hp * (np.linspace(1.0, 0.0, n) ** 1.5)


def resample_linear(x, src_sr, dst_sr):
    if src_sr == dst_sr:
        return x.astype(np.float32)
    n_out = int(round(len(x) * dst_sr / src_sr))
    xp = np.linspace(0, 1, len(x), endpoint=False)
    xq = np.linspace(0, 1, n_out, endpoint=False)
    return np.interp(xq, xp, x).astype(np.float32)


def make_scene_words(text, t_start, t_end):
    words = text.split()
    weights = [max(2, len(w.strip(".,!?:;—-"))) for w in words]
    total_w = sum(weights)
    span = max(0.5, t_end - t_start)
    out = []
    cur = t_start
    for w, wt in zip(words, weights):
        d = span * (wt / total_w)
        out.append({"w": w, "s": round(cur, 3), "e": round(cur + d, 3)})
        cur += d
    return out


def mix_bgm(mix, voice, env_v, bgm_path):
    """Add the 10.2s story-track loop: -18 dB under the narrator while speaking, +6 dB in pauses."""
    if not bgm_path.is_file():
        return mix
    bgm, bgm_sr = sf.read(str(bgm_path), dtype="float32", always_2d=True)
    bgm = resample_linear(bgm.mean(axis=1), bgm_sr, MIX_SR)
    bgm = np.tile(bgm, int(np.ceil(len(voice) / len(bgm))))[: len(voice)]
    duck_bgm = 1.0 - 0.5 * np.minimum(env_v / 0.03, 1.0)
    active = env_v > 0.02
    ref = np.sqrt(np.mean(voice[active] ** 2)) if active.any() else np.sqrt(np.mean(voice ** 2))
    bgm *= ref * 10 ** (-18 / 20) / (np.sqrt(np.mean((bgm * duck_bgm)[active] ** 2)) + 1e-9)
    return mix + bgm * duck_bgm


def main():
    root = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parents[1]
    story = json.loads((root / "case_story.json").read_text(encoding="utf-8"))
    out_dir = root / "build"
    out_dir.mkdir(parents=True, exist_ok=True)

    kokoro = ensure_kokoro()
    voice_name = story.get("voice", "am_michael")
    victorian = story.get("setting") == "victorian"
    rng = np.random.default_rng(7)

    voice_chunks = []
    scenes_meta = []
    words_all = []
    cursor = 0.0

    for idx, sc in enumerate(story["scenes"]):
        # Crisp documentary pacing matching local-3d-shorts-engine
        audio, sr = kokoro.create(sc["text"], voice=voice_name, speed=1.0, lang="en-us")
        audio = resample_linear(np.asarray(audio, dtype=np.float32), sr, MIX_SR)
        lead_pad = int(MIX_SR * 0.42)
        spoken_dur = len(audio) / MIX_SR
        target_dur = max(float(sc["min_dur"]), spoken_dur + 1.05)
        seg_n = int(round(target_dur * MIX_SR))
        seg = np.zeros(seg_n, dtype=np.float32)
        end_copy = min(seg_n, lead_pad + len(audio))
        seg[lead_pad:end_copy] = audio[: end_copy - lead_pad]

        t_spoken_start = cursor + lead_pad / MIX_SR
        t_spoken_end = cursor + end_copy / MIX_SR
        scene_words = make_scene_words(sc["text"], t_spoken_start, t_spoken_end)
        words_all.extend(scene_words)

        # Time each narration beat (declared in case_story.json) against its words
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
            **sc,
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
    t = np.arange(len(voice), dtype=np.float32) / MIX_SR

    # True-crime documentary bed
    bed = (
        0.042 * np.sin(2 * np.pi * 52.0 * t)
        + 0.022 * np.sin(2 * np.pi * 78.0 * t)
        + 0.014 * np.sin(2 * np.pi * 104.0 * t + 0.3 * np.sin(2 * np.pi * 0.22 * t))
    )
    bed *= 0.55 + 0.45 * (np.sin(2 * np.pi * 1.65 * t) ** 4)

    fx = np.zeros_like(voice)
    for sm in scenes_meta:
        i0 = int(sm["start"] * MIX_SR)
        i1 = min(len(fx), int(sm["end"] * MIX_SR))
        st = np.arange(i1 - i0, dtype=np.float32) / MIX_SR
        for offset, clip in [(0.03, radio_beep(MIX_SR, 1480, 0.065, 0.13)), (0.11, radio_beep(MIX_SR, 1180, 0.065, 0.10)), (0.19, radio_squelch(MIX_SR, rng, 0.08, 0.05))]:
            p = i0 + int(offset * MIX_SR)
            if p + len(clip) < len(fx):
                fx[p : p + len(clip)] += clip

        if not victorian and sm["id"] in ("avatar_stop", "cpp_chase", "cpp_pit"):
            fade = np.minimum(st / 0.7, 1.0) * np.minimum((sm["duration"] - st) / 0.7, 1.0)
            wail = 680.0 + 210.0 * np.sin(2 * np.pi * 0.44 * st)
            fx[i0:i1] += 0.028 * fade * np.sin(2 * np.pi * np.cumsum(wail) / MIX_SR)
            sp0, sp1 = sm["speed_range"]
            spd = sp0 + (sp1 - sp0) * (st / max(0.1, sm["duration"]))
            efreq = 42.0 + 0.65 * np.clip(spd, 0, 120)
            ep = 2 * np.pi * np.cumsum(efreq) / MIX_SR
            fx[i0:i1] += 0.044 * fade * (0.7 * np.sin(ep) + 0.3 * np.sin(2.0 * ep))

        if sm["id"] == "cpp_pit":
            tp = i0 + int(3.7 * MIX_SR)
            dn = int(0.65 * MIX_SR)
            if tp + dn < len(fx):
                dt = np.arange(dn, dtype=np.float32) / MIX_SR
                fx[tp : tp + dn] += 0.32 * np.exp(-dt * 9.0) * np.sin(2 * np.pi * (86.0 - 44.0 * dt) * dt)
                fx[tp : tp + dn] += 0.08 * np.exp(-dt * 14.0) * rng.standard_normal(dn).astype(np.float32)
            sp = tp + int(0.08 * MIX_SR)
            sc_n = int(2.2 * MIX_SR)
            if sp + sc_n < len(fx):
                sdt = np.arange(sc_n, dtype=np.float32) / MIX_SR
                senv = np.minimum(sdt / 0.1, 1.0) * np.exp(-sdt * 0.95)
                fx[sp : sp + sc_n] += 0.06 * senv * np.sin(2 * np.pi * (1680 - 240 * sdt) * sdt)

        if sm["id"] == "scotus_photos":
            # Crisp courtroom gavel stamp at 8-1 reveal
            gp = i0 + int(4.6 * MIX_SR)
            gn = int(0.28 * MIX_SR)
            if gp + gn < len(fx):
                dt = np.arange(gn, dtype=np.float32) / MIX_SR
                fx[gp : gp + gn] += 0.25 * np.exp(-dt * 18.0) * np.sin(2 * np.pi * 115.0 * dt)

    win = int(MIX_SR * 0.05)
    env_v = np.convolve(np.abs(voice), np.ones(win, dtype=np.float32) / win, mode="same")
    duck = np.clip(1.0 - env_v * 3.2, 0.36, 1.0)
    mix = voice * 0.94 + (bed + fx) * duck
    mix = mix_bgm(mix, voice, env_v, root / "assets" / "bgm" / "numbers_loop.wav")
    peak = float(np.max(np.abs(mix))) + 1e-6
    if peak > 0.95:
        mix *= 0.95 / peak

    raw_wav = out_dir / "mix_raw.wav"
    final_wav = out_dir / "mix.wav"
    sf.write(str(raw_wav), mix, MIX_SR)
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    subprocess.run([
        ffmpeg, "-hide_banner", "-loglevel", "error", "-y",
        "-i", str(raw_wav), "-af", "loudnorm=I=-14:TP=-1.2:LRA=7",
        "-ar", str(MIX_SR), "-ac", "2", str(final_wav),
    ], check=True)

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
