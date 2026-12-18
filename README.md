# True Crime Hybrid Studio — *Jack the Ripper* (1888)

Free, phone-only, automated GitHub Actions true-crime pipeline combining:
- **Voice & pacing (`local-3d-shorts-engine`):** Free `kokoro-onnx` narrator (`am_michael`) + crisp documentary pacing + police radio/siren/PIT foley (`-14 LUFS`).
- **Real-life photos & documentary templates (`museum-doc-2d-studio`):** Automatic Wikimedia Commons license-checked photo fetching (`Public domain` / `CC0` / `CC-BY`) + Ken Burns archival cards & animated `8–1 RULING` stamp.
- **3D avatars (`rocketbox-drama-3d`):** Real rigged Microsoft Rocketbox GLB avatars (`Security_Male_01` deputy & `Business_Male_03` driver) rendered with Three.js + Playwright + SwiftShader.
- **Car colours & models (`crime-chase-studio` Style 2):** Silver sedan (`#c2cbd9`) + dark-navy/white-cabin patrol cruiser (`#1f2c42` / `#e8edf5`).
- **High-speed chase scenes (`crime-chase-studio` Style 3):** Pure C++17 + OpenMP wet-road night chase with rain, rumble strips, red/blue lightbar reflections, and PIT sparks.
- **Real footage lane (`footage/`):** cuts story-relevant segments from public police/bodycam releases into the same timeline. Add a scene with `"engine": "real_footage"`, `"source_url"`, `"keywords"` (and optional `"start_hint"`); the lane reads the auto-captions, picks the window with the most keyword hits, downloads only that window and renders it to the exact scene length. Run `python footage/render_footage.py .` after `generate_audio.py`. No source audio and no face blurring yet: narration carries the audio, and faces must be blurred before publishing.
- **Automated outputs:**
  - `out/true_crime_hybrid_60s.mp4` (1280×720 16:9 widescreen preview)
  - `out/true_crime_short_teaser.mp4` (720×1280 9:16 vertical YouTube Short teaser auto-cut from peak chase + PIT scenes)
  - `credits.md` (auto-generated Wikimedia Commons attribution)
