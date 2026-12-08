# saas-promo-video

A Claude Code skill and reusable Remotion 4 + FFmpeg toolkit for building crisp, native-feeling SaaS promo videos, product demos, and UI walkthroughs without "AI slop" motion.

## Why this exists

Most generated product demos look unmistakably artificial: blurry upscaled crops, floating rectangles on flat gradients, endless Ken Burns drift, and zooms firing on arbitrary timers instead of real user actions.

This repo encodes the production rules and reusable code to ship demos that feel like Screen Studio or Apple product films:

- **Max zoom = source px / on-screen px**: Never upscale past native capture pixels. Capture at 2×–3× DPI (or rebuild hero/macro UI directly in React) so every character stays razor-sharp.
- **Move the whole window as a camera**: Zoom and pan the entire window frame, chrome, and contact shadow together so labels never get clipped inside a fixed viewport box.
- **Few, action-driven spring zooms**: Orient wide (~1 s), spring into a real click or state change (`spring({ damping: 200 })`), hold steady while the result completes, and spring back out. No constant drift or identical punch-ins on every cut.
- **Synthetic cursor + single event table**: Hide the OS cursor. Drive pointer curves (`minJerk`), click ripples, camera zoom targets, callouts, and SFX hits from one `(frame, x, y)` event source.
- **SFX transients on the impact frame**: Measure each sound effect's loudest sample offset (`scripts/sfx-peak.py`) and shift the clip earlier so the transient lands on the exact click or cut frame.
- **Full-speed QA**: Contact sheets catch layout bugs, not jittery motion. Inspect high-fps frame strips across every zoom/cut and review renders in motion at 1× speed.

## What's inside

```text
saas-promo-video/
├── skill/
│   └── SKILL.md                  # Claude Code skill (pipeline, capture, motion, audio, QA)
├── templates/
│   ├── remotion-kit/             # Minimal working Remotion 4 + React 19 + Rspack project
│   │   ├── package.json
│   │   ├── remotion.config.ts
│   │   ├── tsconfig.json
│   │   ├── public/README.md      # Music & SFX licensing guide
│   │   └── src/
│   │       ├── index.ts          # Remotion root registration
│   │       ├── Root.tsx          # Registers 1920x1080 @ 60fps "Demo" composition
│   │       ├── kit.tsx           # Timing, minJerk, sp, channel(), Show, Reveal, Callout, Sfx, Music, Footage
│   │       ├── Stage.tsx         # Multi-layer 3D window stage + additive spring camera
│   │       ├── Cursor.tsx        # Synthetic SVG cursor + minJerk paths + click ripples
│   │       └── Demo.tsx          # Runnable demo with placeholder UI, click, spring zoom, and CTA
│   └── capture/
│       ├── capture-web.js        # Playwright + CDP virtual-time 60fps frame-exact web/mobile capture
│       └── record-window.ps1     # Windows DPI-aware gdigrab 60fps desktop window capture
├── scripts/
│   ├── beats.py                  # librosa BPM, beat grid, bar starts, and drum drop detector
│   ├── sfx-peak.py               # Measures loudest-sample transient offset (ms & frames) for SFX
│   ├── export-social.sh          # BT.709 limited-range + loudnorm (-14.5 LUFS) + limiter master export
│   └── export-web.sh             # Lightweight 720p30 muted web embed export
├── LICENSE
└── README.md
```

## Quick Start

### 1. Install the Claude Code skill

Copy `skill/` into your local Claude Code skills directory:

```bash
mkdir -p ~/.claude/skills/saas-promo-video
cp skill/SKILL.md ~/.claude/skills/saas-promo-video/SKILL.md
```

*(Optional)* Create `~/.claude/skills/saas-promo-video/local.md` for machine-specific reference projects, paths, and preferences; `SKILL.md` reads it automatically if present.

### 2. Preview the Remotion template

```bash
cd templates/remotion-kit
npm install
npx remotion studio
```

Render a single test frame or the 10-second `Demo` composition:

```bash
npx remotion still src/index.ts Demo out/check.png --frame=120 --scale=0.5
npx remotion render src/index.ts Demo out/Demo-raw.mp4 --codec=h264 --crf=14
```

## Pipeline Overview

```text
inputs  -->  capture  -->  build  -->  audio  -->  render / export  -->  QA
```

1. **Inputs**: Lock brand SVG/hex/fonts, licensed music + soft UI SFX, a tight workflow script (headlines <= 8 words, `|` balanced line breaks), and verified metrics.
2. **Capture**:
   - **Web / Mobile Web**: `node templates/capture/capture-web.js raw` steps Chrome in CDP virtual time (`1000/60` ms/frame) at `3x` scale, logs `events.json`, and pipes PNGs to FFmpeg (`crf 14`, even-dimension padded).
   - **Windows Desktop**: `pwsh -File templates/capture/record-window.ps1 -ProcessName MyApp -Out raw.mp4 -Seconds 15` captures DPI-aware DWM bounds at 60 fps with `-draw_mouse 0`.
   - **Macro / Hero UI**: Rebuild key views directly in React (`Demo.tsx`) for infinite sharpness.
3. **Build**: Compose on one global 60 fps timeline (`<Show from={...}>`, not `<Sequence from>` for camera/cursor layers), driving `Stage`, `Cursor`, `Callout`, and `Reveal` from your event table.
4. **Audio**:
   ```bash
   python scripts/beats.py templates/remotion-kit/public/audio/music.mp3
   python scripts/sfx-peak.py templates/remotion-kit/public/audio/sfx_*.mp3
   ```
   Paste the measured BPM/drop and `PEAK60` offsets into `src/kit.tsx`.
5. **Render & Export**:
   ```bash
   npx remotion render src/index.ts Demo out/Demo-raw.mp4 --codec=h264 --crf=14 --overwrite
   bash scripts/export-social.sh out/Demo-raw.mp4 out/Demo-1080p60.mp4
   bash scripts/export-web.sh out/Demo-raw.mp4 out/Demo-web.mp4
   ```
6. **QA**: Run `npx tsc --noEmit`, inspect `ffprobe` & `ebur128` loudness, generate `ffmpeg tile=` frame strips across every zoom/cut, and watch the full-speed MP4 before shipping.

## Export Specs

| Target | Resolution / FPS | Video Settings | Audio Settings | Tool / Script |
|---|---|---|---|---|
| **LinkedIn / YouTube / X (16:9 Master)** | `1920x1080`, `60 fps` | `libx264`, `-preset slow -crf 18`, `yuv420p`, BT.709 limited range (`tv`) | AAC `192k` @ `48 kHz`, `loudnorm=I=-14.5:TP=-2:LRA=11` + `alimiter=limit=0.82` (peak <= `-1.5 dBFS`) | `scripts/export-social.sh` |
| **Reels / Shorts / TikTok (9:16 Vertical)** | `1080x1920`, `60 fps` | Re-framed composition (never centre-cropped), `yuv420p`, BT.709 `tv` | AAC `192k` @ `48 kHz`, `-14.5 LUFS` + limiter | Dedicated 9:16 `Composition` + `export-social.sh` |
| **Web / Docs / GitHub Embed** | `720px` wide (`720:-2`), `30 fps` | `libx264`, `-preset slow -crf 25`, `yuv420p`, `+faststart` (~5–12 MB) | Muted (`-an`) | `scripts/export-web.sh` |

## License

[MIT](LICENSE)
