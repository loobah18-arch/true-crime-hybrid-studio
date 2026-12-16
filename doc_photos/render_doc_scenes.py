"""Museum-doc-2d-studio inspired documentary motion templates with real Wikimedia Commons photos.

Renders:
  - build/segs/setup_photos.mp4   (Scene 1: Coweta County Courthouse + Georgia State Patrol Cruiser + speed radar card)
  - build/segs/scotus_photos.mp4  (Scene 5: U.S. Supreme Court + Justice Scalia portrait + animated 8-1 ruling stamp)
"""
import json
import math
import subprocess
import sys
from pathlib import Path

import imageio_ffmpeg
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont


def load_font(size, bold=False):
    cands = (
        [
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
            "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        ]
        if bold
        else ["/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]
    )
    for c in cands:
        if Path(c).is_file():
            return ImageFont.truetype(c, size)
    return ImageFont.load_default()


def load_mono(size):
    for c in [
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf",
    ]:
        if Path(c).is_file():
            return ImageFont.truetype(c, size)
    return load_font(size, True)


def clamp(v, a=0.0, b=1.0):
    return max(a, min(b, v))


def smooth(t):
    t = clamp(t)
    return t * t * (3.0 - 2.0 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def cover_crop(img, tw, th, zoom=1.0, pan_x=0.5, pan_y=0.5):
    iw, ih = img.size
    scale = max(tw / iw, th / ih) * zoom
    nw, nh = int(iw * scale), int(ih * scale)
    rs = img.resize((nw, nh), Image.Resampling.LANCZOS)
    max_x, max_y = max(0, nw - tw), max(0, nh - th)
    x0 = int(max_x * clamp(pan_x))
    y0 = int(max_y * clamp(pan_y))
    return rs.crop((x0, y0, x0 + tw, y0 + th))


def load_photo(path, fallback_rgb=(28, 36, 48)):
    if path.is_file():
        return Image.open(path).convert("RGB")
    return Image.new("RGB", (1280, 720), fallback_rgb)


def dark_doc_bg(img, W, H, darkness=0.45):
    bg = cover_crop(img, W, H, zoom=1.18).filter(ImageFilter.GaussianBlur(14))
    return ImageEnhance.Brightness(bg).enhance(darkness)


def open_writer(ffmpeg, out_path, W, H, fps):
    return subprocess.Popen(
        [
            ffmpeg, "-hide_banner", "-loglevel", "error", "-y",
            "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(fps),
            "-i", "-", "-c:v", "libx264", "-preset", "fast", "-crf", "19", "-pix_fmt", "yuv420p",
            str(out_path),
        ],
        stdin=subprocess.PIPE,
    )


def render_setup(sc, photos_dir, out_path, W, H, fps, ffmpeg):
    coweta = load_photo(photos_dir / "coweta.jpg")
    gsp = load_photo(photos_dir / "gsp.jpg")
    f_xl = load_font(54, True)
    f_md = load_font(26, True)
    f_sm = load_font(17, True)
    f_mono = load_mono(17)
    n = sc["frames"]
    proc = open_writer(ffmpeg, out_path, W, H, fps)

    for i in range(n):
        u = i / max(1, n - 1)
        if u < 0.52:
            # Shot 1A: Full-bleed Coweta County Courthouse Ken Burns + archival title card
            su = u / 0.52
            frame = cover_crop(coweta, W, H, zoom=lerp(1.04, 1.18, su), pan_x=lerp(0.42, 0.58, su), pan_y=0.45)
            frame = ImageEnhance.Brightness(frame).enhance(0.62)
            frame = ImageEnhance.Contrast(frame).enhance(1.12)
            d = ImageDraw.Draw(frame, "RGBA")
            # subtle dark left gradient band for title legibility
            d.rectangle([0, 0, W, H], fill=(10, 14, 24, 95))
            d.rounded_rectangle([68, 170, 560, 214], radius=6, fill=(185, 36, 44, 235))
            d.text((88, 192), "ARCHIVE CASE  ·  MARCH 2001", font=f_mono, fill=(255, 255, 255), anchor="lm")
            slide = int(lerp(40, 0, smooth(min(1.0, su * 2.5))))
            d.text((68, 265 + slide), "SCOTT v. HARRIS", font=f_xl, fill=(248, 250, 255), anchor="lm")
            d.text((68, 326 + slide), "Coweta County, Georgia  →  U.S. Supreme Court", font=f_md, fill=(255, 218, 92), anchor="lm")
            # Real photo attribution pill (museum-doc-2d-studio practice)
            d.rounded_rectangle([68, H - 142, 620, H - 104], radius=4, fill=(8, 12, 20, 195))
            d.text((82, H - 123), "PHOTO: Coweta County Courthouse, Newnan GA (CC BY 2.0)", font=f_sm, fill=(205, 218, 235), anchor="lm")
        else:
            # Shot 1B: Split archival plate — real Georgia State Patrol Charger + 73 in 55 radar readout
            su = (u - 0.52) / 0.48
            frame = dark_doc_bg(gsp, W, H, darkness=0.35)
            d = ImageDraw.Draw(frame, "RGBA")
            # Polaroid / museum plate with subtle parallax zoom
            pw, ph = 640, 410
            px, py = 74, 140 + int(lerp(20, 0, smooth(min(1.0, su * 2.4))))
            d.rounded_rectangle([px - 10, py - 10, px + pw + 10, py + ph + 44], radius=8, fill=(238, 236, 230, 245))
            photo_crop = cover_crop(gsp, pw, ph, zoom=lerp(1.02, 1.14, su), pan_x=0.5, pan_y=0.52)
            frame.paste(photo_crop, (px, py))
            d.text((px + 12, py + ph + 20), "Georgia State Patrol Cruiser — Wikimedia Commons (CC BY 2.0)", font=f_mono, fill=(36, 40, 48), anchor="lm")
            # Radar clock card on right
            rx, ry = 768, 178
            d.rounded_rectangle([rx, ry, rx + 438, ry + 318], radius=12, fill=(10, 16, 26, 238), outline=(245, 72, 72), width=3)
            d.text((rx + 28, ry + 42), "RADAR LOG · INITIAL STOP", font=f_mono, fill=(255, 130, 130), anchor="lm")
            spd_disp = int(lerp(55, 73, smooth(min(1.0, su * 2.0))))
            d.text((rx + 28, ry + 126), f"{spd_disp} MPH", font=load_mono(76), fill=(255, 78, 78), anchor="lm")
            d.text((rx + 28, ry + 196), "POSTED LIMIT:  55 MPH", font=f_mono, fill=(225, 235, 245), anchor="lm")
            d.text((rx + 28, ry + 236), "VIOLATION:     +18 OVER LIMIT", font=f_mono, fill=(255, 212, 92), anchor="lm")
            d.text((rx + 28, ry + 276), "OUTCOME:       DID NOT STOP", font=f_mono, fill=(255, 110, 110), anchor="lm")

        proc.stdin.write(frame.tobytes())

    proc.stdin.close()
    if proc.wait() != 0:
        raise SystemExit("ffmpeg failed on setup_photos")


def render_scotus(sc, photos_dir, out_path, W, H, fps, ffmpeg):
    scotus = load_photo(photos_dir / "scotus.jpg")
    scalia = load_photo(photos_dir / "scalia.jpg")
    f_lg = load_font(42, True)
    f_md = load_font(22, True)
    f_sm = load_font(17, True)
    f_mono = load_mono(17)
    n = sc["frames"]
    proc = open_writer(ffmpeg, out_path, W, H, fps)

    for i in range(n):
        u = i / max(1, n - 1)
        frame = cover_crop(scotus, W, H, zoom=lerp(1.03, 1.15, u), pan_x=0.5, pan_y=lerp(0.42, 0.50, u))
        frame = ImageEnhance.Brightness(frame).enhance(0.55)
        frame = ImageEnhance.Contrast(frame).enhance(1.12)
        d = ImageDraw.Draw(frame, "RGBA")
        d.rectangle([0, 0, W, H], fill=(10, 14, 24, 98))

        # Left court document card
        cx0, cy0 = 70, 130
        d.rounded_rectangle([cx0, cy0, cx0 + 680, cy0 + 425], radius=12, fill=(14, 20, 32, 232), outline=(212, 175, 55), width=3)
        d.text((cx0 + 36, cy0 + 46), "U.S. SUPREME COURT  ·  APRIL 30, 2007", font=f_mono, fill=(238, 202, 92), anchor="lm")
        d.text((cx0 + 36, cy0 + 106), "SCOTT v. HARRIS", font=f_lg, fill=(248, 250, 255), anchor="lm")
        d.text((cx0 + 36, cy0 + 150), "550 U.S. 372  ·  Fourth Amendment Precedent", font=f_md, fill=(175, 208, 242), anchor="lm")
        d.line([(cx0 + 36, cy0 + 186), (cx0 + 644, cy0 + 186)], fill=(120, 140, 170, 140), width=2)
        d.text((cx0 + 36, cy0 + 224), "Majority Opinion: Justice Antonin Scalia", font=f_md, fill=(238, 242, 248), anchor="lm")
        d.text((cx0 + 36, cy0 + 266), "Sole Dissent:     Justice John Paul Stevens", font=f_md, fill=(195, 208, 224), anchor="lm")

        # Animated 8-1 RULING stamp slamming down at u=0.42
        if u > 0.40:
            su = smooth(min(1.0, (u - 0.40) / 0.14))
            sc_s = lerp(1.35, 1.0, su)
            rw, rh = int(420 * sc_s), int(84 * sc_s)
            rx0, ry0 = cx0 + 36, cy0 + 312
            d.rounded_rectangle([rx0, ry0, rx0 + rw, ry0 + rh], radius=10, fill=(190, 34, 42, 232), outline=(255, 222, 110), width=3)
            d.text((rx0 + rw // 2, ry0 + rh // 2), "8–1 RULING: LAWFUL", font=load_font(int(30 * sc_s), True), fill=(255, 255, 255), anchor="mm")

        # Right museum portrait frame — Justice Antonin Scalia (Public domain!)
        px, py, pw, ph = 825, 130, 365, 425
        slide = int(lerp(36, 0, smooth(min(1.0, u * 3.0))))
        d.rounded_rectangle([px - 10, py - 10 + slide, px + pw + 10, py + ph + 10 + slide], radius=10, fill=(212, 175, 55, 235))
        port = cover_crop(scalia, pw, ph, zoom=lerp(1.0, 1.08, u), pan_x=0.5, pan_y=0.22)
        frame.paste(port, (px, py + slide))
        d.rectangle([px, py + ph - 54 + slide, px + pw, py + ph + slide], fill=(10, 14, 22, 220))
        d.text((px + pw // 2, py + ph - 27 + slide), "Justice Antonin Scalia (Public domain)", font=f_sm, fill=(238, 242, 248), anchor="mm")

        d.rounded_rectangle([70, H - 134, 620, H - 98], radius=4, fill=(8, 12, 20, 195))
        d.text((84, H - 116), "PHOTO: U.S. Supreme Court Building (Wikimedia CC BY-SA 3.0)", font=f_sm, fill=(205, 218, 235), anchor="lm")
        proc.stdin.write(frame.tobytes())

    proc.stdin.close()
    if proc.wait() != 0:
        raise SystemExit("ffmpeg failed on scotus_photos")


def main():
    root = Path(sys.argv[1]).resolve()
    tl = json.loads((root / "build" / "timeline.json").read_text(encoding="utf-8"))
    photos_dir = root / "build" / "photos"
    segs = root / "build" / "segs"
    segs.mkdir(parents=True, exist_ok=True)
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    W, H, fps = tl["width"], tl["height"], tl["fps"]

    for sc in tl["scenes"]:
        if sc["id"] == "setup_photos":
            print(f"[doc] rendering {sc['id']} ({sc['frames']} frames)...", flush=True)
            render_setup(sc, photos_dir, segs / f"{sc['id']}.mp4", W, H, fps, ffmpeg)
        elif sc["id"] == "scotus_photos":
            print(f"[doc] rendering {sc['id']} ({sc['frames']} frames)...", flush=True)
            render_scotus(sc, photos_dir, segs / f"{sc['id']}.mp4", W, H, fps, ffmpeg)


if __name__ == "__main__":
    main()
