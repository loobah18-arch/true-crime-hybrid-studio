"""Concatenate all 6 hybrid scene MP4s, overlay unified police-radio HUD + synced captions, mux audio, and auto-cut 9:16 Short teaser."""
import json
import math
import subprocess
import sys
from pathlib import Path

import imageio_ffmpeg
from PIL import Image, ImageDraw, ImageFont


def load_font(size, bold=False):
    for c in (["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"] if bold else ["/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]):
        if Path(c).is_file():
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def load_mono(size):
    for c in ["/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf", "/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf"]:
        if Path(c).is_file():
            return ImageFont.truetype(c, size)
    return load_font(size, True)


def main():
    root = Path(sys.argv[1]).resolve()
    build = root / "build"
    segs = build / "segs"
    out_dir = root / "out"
    out_dir.mkdir(parents=True, exist_ok=True)
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()

    tl = json.loads((build / "timeline.json").read_text(encoding="utf-8"))
    W, H, FPS = tl["width"], tl["height"], tl["fps"]
    scenes = tl["scenes"]
    words = tl["words"]

    concat_txt = build / "concat.txt"
    lines = []
    for s in scenes:
        seg = segs / f"{s['id']}.mp4"
        if not seg.is_file():
            raise SystemExit(f"Missing segment: {seg}")
        lines.append(f"file '{seg.as_posix()}'")
    concat_txt.write_text("\n".join(lines) + "\n", encoding="utf-8")

    raw_joined = build / "joined_raw.mp4"
    subprocess.run([
        ffmpeg, "-hide_banner", "-loglevel", "error", "-y",
        "-f", "concat", "-safe", "0", "-i", str(concat_txt),
        "-c:v", "libx264", "-preset", "fast", "-crf", "19", "-pix_fmt", "yuv420p", "-r", str(FPS),
        str(raw_joined),
    ], check=True)

    f_mono = load_mono(15)
    f_cap = load_font(27, True)
    f_spd = load_font(22, True)
    out_mp4 = out_dir / "true_crime_hybrid_60s.mp4"

    reader = subprocess.Popen(
        [ffmpeg, "-hide_banner", "-loglevel", "error", "-i", str(raw_joined), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
        stdout=subprocess.PIPE,
    )
    writer = subprocess.Popen(
        [
            ffmpeg, "-hide_banner", "-loglevel", "error", "-y",
            "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
            "-i", str(build / "mix.wav"),
            "-c:v", "libx264", "-preset", "fast", "-crf", "19", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "160k", "-shortest", str(out_mp4),
        ],
        stdin=subprocess.PIPE,
    )

    fb = W * H * 3
    fi = 0
    while True:
        chunk = reader.stdout.read(fb)
        if len(chunk) < fb:
            break
        t = fi / FPS
        sc = next((s for s in scenes if s["start"] <= t < s["end"]), scenes[-1])
        u = max(0.0, min(1.0, (t - sc["start"]) / max(0.01, sc["duration"])))
        img = Image.frombytes("RGB", (W, H), chunk)
        d = ImageDraw.Draw(img, "RGBA")

        # Top unified true-crime HUD
        d.rectangle([0, 0, W, 56], fill=(8, 12, 20, 205))
        d.line([(0, 56), (W, 56)], fill=(75, 118, 165, 160), width=2)
        if (fi % 30) < 20:
            d.ellipse([20, 18, 38, 36], fill=(245, 45, 55))
        d.text((48, 28), f"{sc['cam']}  |  {sc['location']}", font=f_mono, fill=(235, 242, 250), anchor="lm")

        d.rounded_rectangle([W - 500, 10, W - 18, 46], radius=6, fill=(18, 30, 46, 225), outline=(88, 170, 245, 200), width=1)
        d.text((W - 486, 28), sc["radio"], font=f_mono, fill=(145, 215, 255), anchor="lm")
        for bi in range(9):
            bh = int(6 + 13 * abs(math.sin(t * 11.0 + bi * 0.9)))
            bx = W - 102 + bi * 8
            d.rectangle([bx, 28 - bh // 2, bx + 4, 28 + bh // 2], fill=(95, 205, 255))

        sp0, sp1 = sc["speed_range"]
        if sp0 > 0 or sp1 > 0:
            spd = int(sp0 + (sp1 - sp0) * u)
            d.rounded_rectangle([20, H - 140, 168, H - 90], radius=8, fill=(10, 16, 26, 220), outline=(255, 82, 82) if spd >= 85 else (115, 170, 225), width=2)
            d.text((94, H - 115), f"{spd:3d} MPH", font=f_spd, fill=(255, 98, 98) if spd >= 85 else (240, 246, 252), anchor="mm")

        # Bottom word-highlighted caption bar
        active = 0
        for i, w in enumerate(words):
            if w["s"] <= t + 0.02:
                active = i
            else:
                break
        g0 = (active // 6) * 6
        grp = words[g0 : g0 + 6]
        act_i = active - g0
        d.rectangle([0, H - 76, W, H], fill=(6, 10, 18, 215))
        full = " ".join(w["w"] for w in grp)
        cx = (W - d.textlength(full, font=f_cap)) / 2.0
        for wi, w in enumerate(grp):
            txt = w["w"] + (" " if wi < len(grp) - 1 else "")
            d.text((cx, H - 38), txt, font=f_cap, fill=(255, 218, 72) if wi == act_i else (238, 242, 248), anchor="lm")
            cx += d.textlength(txt, font=f_cap)

        if fi < 14:
            d.rectangle([0, 0, W, H], fill=(0, 0, 0, int(255 * (1.0 - fi / 14.0))))
        writer.stdin.write(img.tobytes())
        fi += 1

    reader.stdout.close()
    reader.wait()
    writer.stdin.close()
    if writer.wait() != 0:
        raise SystemExit("ffmpeg assemble failed")
    print(f"Wrote {out_mp4} ({fi} frames)")

    # Automated 9:16 vertical Short teaser: scenes flagged "teaser", else the C++ chase + PIT
    teaser = [s for s in scenes if s.get("teaser")]
    if teaser:
        s_start, s_end = teaser[0]["start"], teaser[-1]["end"]
    else:
        s_start = next(s["start"] for s in scenes if s["id"] == "cpp_chase")
        s_end = next(s["end"] for s in scenes if s["id"] == "cpp_pit")
    dur = s_end - s_start
    font_opt = ""
    for fc in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"):
        if Path(fc).is_file():
            font_opt = f"fontfile={fc}:"
            break
    # drawtext chokes on quotes/colons, so keep overlay text to plain characters
    clean = lambda s: "".join(c for c in str(s) if c.isalnum() or c in " /.,!?-").strip()
    short_mp4 = out_dir / "true_crime_short_teaser.mp4"
    subprocess.run([
        ffmpeg, "-hide_banner", "-loglevel", "error", "-y",
        "-ss", f"{s_start:.2f}", "-t", f"{dur:.2f}", "-i", str(out_mp4),
        "-vf",
        "crop=405:720:(iw-405)/2:0,scale=720:1280,"
        "drawbox=x=0:y=0:w=iw:h=136:color=black@0.80:t=fill,"
        f"drawtext={font_opt}text='{clean(tl.get('case_tag', 'TRUE CRIME'))}':fontcolor=#ffdc48:fontsize=36:x=(w-text_w)/2:y=44,"
        f"drawtext={font_opt}text='{clean(tl.get('title', 'FULL EPISODE'))}':fontcolor=white:fontsize=25:x=(w-text_w)/2:y=92",
        "-c:v", "libx264", "-preset", "fast", "-crf", "20", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "128k", str(short_mp4),
    ], check=True)
    print(f"Wrote {short_mp4} ({dur:.1f}s)")


if __name__ == "__main__":
    main()
