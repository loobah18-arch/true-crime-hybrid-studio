"""Self-check for the BGM bed: -18 dB under the voice while speaking, louder in the pauses."""
from pathlib import Path

import numpy as np

from generate_audio import MIX_SR, mix_bgm

ROOT = Path(__file__).resolve().parents[1]
BGM = ROOT / "assets" / "bgm" / "numbers_loop.wav"


def main():
    assert BGM.is_file(), f"missing BGM asset: {BGM}"
    dur = 30.0
    t = np.arange(int(dur * MIX_SR), dtype=np.float32) / MIX_SR
    speech = (np.sin(2 * np.pi * 0.5 * t) > 0).astype(np.float32)  # 1s on, 1s off
    voice = 0.3 * speech * np.sin(2 * np.pi * 180 * t).astype(np.float32)
    win = int(MIX_SR * 0.05)
    env_v = np.convolve(np.abs(voice), np.ones(win, dtype=np.float32) / win, mode="same")

    out = mix_bgm(np.zeros_like(voice), voice, env_v, BGM)
    assert np.isfinite(out).all() and np.abs(out).max() > 0.01, "BGM silent or broken"
    assert np.abs(out[int(25 * MIX_SR):]).max() > 0, "BGM does not fill the whole timeline"

    active = env_v > 0.02
    ref = np.sqrt(np.mean(voice[active] ** 2))
    level = 20 * np.log10(np.sqrt(np.mean(out[active] ** 2)) / ref)
    assert abs(level + 18) < 0.5, f"under-voice level is {level:.1f} dB, want -18"

    pause = env_v < 0.005
    pause_level = 20 * np.log10(np.sqrt(np.mean(out[pause] ** 2)) / ref)
    assert pause_level > level + 3, f"no ducking: speaking {level:.1f} dB, pause {pause_level:.1f} dB"
    print(f"ok: -18 dB under the voice ({level:.1f} dB), {pause_level:.1f} dB in pauses")


if __name__ == "__main__":
    main()
