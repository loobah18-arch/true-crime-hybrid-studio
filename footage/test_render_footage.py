"""Checks for the real-footage lane: VTT parsing, window choice, exact frame cut."""
import subprocess

import imageio_ffmpeg

import render_footage
from render_footage import count_frames, parse_vtt, pick_window, render_segment

VTT = """WEBVTT
Kind: captions
Language: en

00:00:01.000 --> 00:00:04.000
welcome back to the channel

00:00:04.000 --> 00:00:08.000
the officer asks for license and registration

00:00:08.000 --> 00:00:12.000
<v Officer>sir please step out of the vehicle
step out now
"""


def test_parse_vtt_strips_tags_and_merges_lines():
    cues = parse_vtt(VTT)
    assert cues[0] == (1.0, 4.0, "welcome back to the channel")
    assert cues[2][2] == "sir please step out of the vehicle step out now"


def test_pick_window_finds_keyword_moment():
    t0 = pick_window(parse_vtt(VTT), 4.0, ["license", "registration", "step out"])
    assert 3.4 <= t0 <= 8.0


def test_pick_window_falls_back_to_hint():
    assert pick_window(parse_vtt(VTT), 4.0, [], start_hint=42.0) == 42.0
    assert pick_window([], 4.0, ["x"], start_hint=7.0) == 7.0


def test_render_segment_exact_frames(tmp_path):
    """A 2s source cut at 1.2s must still produce exactly 90 frames (padded)."""
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    clip = tmp_path / "clip.mp4"
    subprocess.run([
        ffmpeg, "-hide_banner", "-loglevel", "error", "-y",
        "-f", "lavfi", "-i", "testsrc=duration=2:size=320x240:rate=30",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", str(clip),
    ], check=True)
    out = tmp_path / "seg.mp4"
    render_segment(ffmpeg, clip, out, t0=1.2, frames=90, fps=30, width=1280, height=720)
    assert count_frames(ffmpeg, out) == 90


def test_render_scene_reuses_cached_source(tmp_path, monkeypatch):
    """With captions + full source already cached, no download may happen."""
    calls = []
    monkeypatch.setattr(render_footage, "yt_dlp", lambda args: calls.append(args))
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    url = "https://example.com/v"
    cdir = render_footage.source_cache(url, tmp_path / "cache")
    (cdir / "src.en.vtt").write_text(VTT, encoding="utf-8")
    subprocess.run([
        ffmpeg, "-hide_banner", "-loglevel", "error", "-y",
        "-f", "lavfi", "-i", "testsrc=duration=30:size=320x240:rate=30",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", str(cdir / "full.mp4"),
    ], check=True)
    sc = {"id": "s1", "source_url": url, "frames": 60, "keywords": ["license"]}
    out = tmp_path / "seg.mp4"
    render_footage.render_scene(sc, out, {"fps": 30, "width": 1280, "height": 720}, ffmpeg, tmp_path / "cache")
    assert calls == []
    assert count_frames(ffmpeg, out) == 60
