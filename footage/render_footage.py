"""Real-footage lane: cut story-relevant segments from public police/bodycam videos.

For every timeline scene with "engine": "real_footage", renders a silent
build/segs/<id>.mp4 of exactly the scene's frame count, ready for
scripts/assemble.py (the narration in build/mix.wav carries the audio).

Scene config in case_story.json:

  {
    "id": "bodycam_stop",
    "engine": "real_footage",
    "min_dur": 12.0,
    "radio": "DISPATCH // TRAFFIC STOP",
    "location": "I-95, FLORIDA",
    "cam": "BODYCAM 01",
    "speed_range": [0, 0],
    "text": "The stop begins as a routine plate check ...",
    "source_url": "https://www.youtube.com/watch?v=XXXXXXXX",
    "keywords": ["license", "registration", "step out"],
    "start_hint": 240.0
  }

Segment choice: the N-second window whose auto-captions hit the most
keywords; start_hint (or the first caption) when nothing matches. Only that
window is downloaded from the source.

shortcut: no face/plate blurring and no original source audio - narration
carries the audio; add blurring before publishing footage of real people.
"""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

import imageio_ffmpeg

TS = re.compile(r"(\d+):(\d+):(\d+)[.,](\d+)\s+-->\s+(\d+):(\d+):(\d+)[.,](\d+)")


def ts_to_s(h, m, s, ms):
    return int(h) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000.0


def parse_vtt(text):
    """VTT -> [(start, end, text)], tags stripped, rolling duplicates removed."""
    cues, cur = [], None
    for line in text.splitlines():
        m = TS.search(line)
        if m:
            g = m.groups()
            cur = [ts_to_s(*g[:4]), ts_to_s(*g[4:]), ""]
            cues.append(cur)
        elif cur is not None and line.strip():
            cur[2] += " " + line.strip()
        elif not line.strip():
            cur = None
    out, last = [], None
    for s, e, txt in cues:
        txt = re.sub(r"<[^>]+>", "", txt)
        txt = re.sub(r"\s+", " ", txt).strip()
        if txt and txt != last:
            out.append((s, e, txt))
            last = txt
    return out


def pick_window(cues, target, keywords, start_hint=None):
    """Start time of the target-length window with the most keyword hits."""
    if not cues:
        return float(start_hint or 0.0)
    kw = [k.lower() for k in keywords]
    if kw:
        best, best_hits = None, 0
        for s, _, _ in cues:
            hits = sum(
                sum(1 for k in kw if k in txt.lower())
                for cs, ce, txt in cues
                if ce >= s and cs <= s + target
            )
            if hits > best_hits:
                best, best_hits = s, hits
        if best is not None:
            return max(0.0, best - 0.4)  # start a beat before the words
    return float(start_hint if start_hint is not None else cues[0][0])


def yt_dlp(args):
    exe = shutil.which("yt-dlp")
    if not exe:
        raise SystemExit("yt-dlp not found - install it with: pip install yt-dlp")
    cookies = os.environ.get("YOUTUBE_COOKIES")
    if cookies:
        # YouTube bot-checks datacenter IPs; a cookies secret lifts that
        cf = Path(os.environ.get("TMPDIR") or "/tmp") / "yt-cookies.txt"
        cf.write_text(cookies)
        args = ["--cookies", str(cf), *args]
    subprocess.run([exe, *args], check=True)


def count_frames(ffmpeg, path):
    r = subprocess.run([ffmpeg, "-i", str(path), "-f", "null", "-"], capture_output=True, text=True)
    m = re.findall(r"frame=\s*(\d+)", r.stderr)
    return int(m[-1]) if m else -1


def render_segment(ffmpeg, clip, out, t0, frames, fps, width, height):
    """Cut `frames` frames from t0; pad with the last frame if the clip ends early."""
    dur = frames / fps
    subprocess.run([
        ffmpeg, "-hide_banner", "-loglevel", "error", "-y",
        "-ss", f"{max(0.0, t0):.3f}", "-i", str(clip),
        "-vf",
        f"scale={width}:{height}:force_original_aspect_ratio=increase,"
        f"crop={width}:{height},fps={fps},"
        f"tpad=stop_mode=clone:stop_duration={dur:.3f}",
        "-frames:v", str(frames), "-an",
        "-c:v", "libx264", "-preset", "fast", "-crf", "19", "-pix_fmt", "yuv420p",
        str(out),
    ], check=True)
    got = count_frames(ffmpeg, out)
    if got != frames:
        raise SystemExit(f"{out.name}: expected {frames} frames, got {got}")


def source_cache(url, cache_root):
    d = cache_root / hashlib.sha1(url.encode()).hexdigest()[:12]
    d.mkdir(parents=True, exist_ok=True)
    return d


def render_scene(sc, seg_path, tl, ffmpeg, cache_root):
    fps, width, height = tl["fps"], tl["width"], tl["height"]
    frames = sc["frames"]
    target = frames / fps
    url = sc["source_url"]
    cdir = source_cache(url, cache_root)
    # captions are small: get them first and choose the moment from them
    vtt = next(cdir.glob("src*.vtt"), None)
    if vtt is None:
        yt_dlp([
            "--no-progress", "--skip-download", "--write-auto-subs", "--write-subs",
            "--sub-langs", "en.*", "--sub-format", "vtt",
            "-o", str(cdir / "src.%(ext)s"), url,
        ])
        vtt = next(cdir.glob("src*.vtt"), None)
    cues = parse_vtt(vtt.read_text(encoding="utf-8", errors="ignore")) if vtt else []
    t0 = pick_window(cues, target, sc.get("keywords", []), sc.get("start_hint"))

    margin = 6.0
    sec_start = max(0.0, t0 - margin)
    sec_end = t0 + target + margin
    fmt = ["--no-progress", "-f", "bv*[height<=1080]+ba/b[height<=1080]/b"]
    full = next(cdir.glob("full.*"), None)
    if full is not None:
        # an earlier scene already pulled the whole video: just cut locally
        clip, base = full, 0.0
    else:
        try:
            yt_dlp([*fmt, "--download-sections", f"*{sec_start}-{sec_end}", "-o", str(cdir / "sec.%(ext)s"), url])
            clip, base = next(cdir.glob("sec.*")), sec_start
        except subprocess.CalledProcessError:
            # some sources (or YouTube ranges) refuse section downloads; take the whole video once
            yt_dlp([*fmt, "-o", str(cdir / "full.%(ext)s"), url])
            clip, base = next(cdir.glob("full.*")), 0.0
    try:
        render_segment(ffmpeg, clip, seg_path, t0 - base, frames, fps, width, height)
    finally:
        if clip.name.startswith("sec."):
            clip.unlink()  # a section file is only good for this scene


def main():
    root = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parents[1]
    tl = json.loads((root / "build" / "timeline.json").read_text(encoding="utf-8"))
    segs = root / "build" / "segs"
    segs.mkdir(parents=True, exist_ok=True)
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    todo = [sc for sc in tl["scenes"] if sc.get("engine") == "real_footage"]
    if not todo:
        print("[footage] no real_footage scenes - nothing to do")
        return
    for sc in todo:
        print(f"[footage] {sc['id']}: {sc['source_url']}", flush=True)
        render_scene(sc, segs / f"{sc['id']}.mp4", tl, ffmpeg, root / "build" / "footage_cache")
        print(f"[footage] wrote {segs / (sc['id'] + '.mp4')}", flush=True)


if __name__ == "__main__":
    main()
