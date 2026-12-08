# Audio & Capture Assets

Place project-specific media assets here before rendering:

```
public/
  audio/
    music.mp3          # Licensed background track
    sfx_click.mp3      # Soft UI click
    sfx_pop.mp3        # Subtle pop / toggle
    sfx_success.mp3    # Completion chime
    sfx_whoosh.mp3     # Light section transition whoosh
    CREDITS.md         # Track title, source URL, license note, download date
  clips/
    demo.mp4           # Screen capture from templates/capture/
```

## Music & SFX Licensing Rules

1. **Always use commercially licensed audio.** Commercial tracks and slowed-and-reverb edits get claimed or muted on YouTube, Instagram, and TikTok and cannot be used in paid ads.
2. **Recommended royalty-free sources:**
   - **Mixkit** (`mixkit.co/free-stock-music/`, `mixkit.co/free-sound-effects/`): free for commercial use, no attribution required.
   - **Pixabay / Artlist / Epidemic Sound** (check the specific track license for paid ad usage).
3. **Download & log:** Download tracks with `curl` / `curl.exe` and record the source URL and license in `public/audio/CREDITS.md`.
4. **Measure timing before editing:**
   - Run `python ../../scripts/beats.py public/audio/music.mp3` to get the exact BPM, beat grid, bar starts, and drum drop timestamp for `src/kit.tsx`.
   - Run `python ../../scripts/sfx-peak.py public/audio/sfx_*.mp3` to get the exact transient offsets in frames (`PEAK60`) so every SFX peak lands directly on the impact frame.
