---
name: t3-code-wrapped
description: Generate a Spotify Wrapped-style 12-chapter interactive story (with evolving Web Audio API synth soundtrack, auto-advancing progress bars, hold-to-pause, 24-hour radial clock, monthly surge chart, signature words & holographic aura card), plus a viral 16:9 X share card (2400x1350 PNG), 9:16 collectible agent receipt (1080x1920 PNG), and 10-second 60fps animated X reel (WebM) from your local T3 Code history. Runs 100% locally and read-only against ~/.t3/userdata/ with zero external dependencies and zero uploads. Use whenever the user asks for "T3 Code Wrapped", "my T3 stats", "year in review", "wrapped story", "agent receipt", or "shareable X card".
license: MIT
---

# T3 Code Wrapped

Generate a full **Spotify Wrapped-style 12-chapter interactive story** (complete with evolving browser-synthesized Web Audio API soundtrack, auto-advancing segmented progress bars, tap left/right, hold-to-pause, and bespoke ambient visual worlds per chapter) plus a **16:9 X Share Card**, **9:16 Collectible Agent Receipt**, and **10-Second 60fps Animated X Reel** — 100% locally, strictly read-only, with zero dependencies.

## Privacy & Trust Rules (Mandatory)
1. **Strictly read-only**: Never write to or mutate `~/.t3/userdata/statev2.sqlite` or `usage-scan-cache-v*.json`.
2. **100% local**: Never upload stats, prompts, or project metadata anywhere.
3. **Privacy-safe by default**: Project titles stay redacted unless `--show-projects` is explicitly passed. Signature words are matched strictly against a safe universal coding-verb allowlist so zero private names or paths can ever appear.

## Workflow

### 1. Run the Zero-Dependency Extractor & Renderer
```bash
node <skill-dir>/scripts/cli.mjs --out-dir ./.t3-wrapped
```

Optional flags:
- `--year 2026` — filter telemetry to one calendar year (default: all-time)
- `--view <id>` — `story` (default 12-chapter Spotify story), `card` (16:9 X Card), or `receipt` (9:16 Agent Receipt)
- `--slide <0-11>` — open directly on a specific story chapter
- `--theme <id>` — `obsidian-rose` (default), `solar-eclipse`, `editorial-zine`, or `chromatic-glass` (for X Card & Receipt)
- `--handle "@username"` — personalize the handle badge across story, cards, receipts & video reels
- `--show-projects` — reveal real project titles locally instead of redacted labels
- `--base-dir <path>` or `--db <path>` — for custom T3 Code `--base-dir` installations
- `--demo` — run with the anonymized sample dataset if no local T3 database exists yet

*(Combines `~/.t3/userdata/usage-scan-cache-v*.json` + `usage-model-rates.json` with `statev2.sqlite` using built-in `node:sqlite`, with automatic Python 3 `sqlite3` fallback via `scripts/extract.py`.)*

### 2. Preview & Render Inline Inside T3 Code
When running inside T3 Code with `html_preview` and `html_render` available:
1. Call `html_preview` with `path: "<abs-path-to>/.t3-wrapped/wrapped.html"` to verify visual fit, zero console errors, and exact `contentHeight`.
2. Call `html_render` with `path: "<abs-path-to>/.t3-wrapped/wrapped.html"`, `title: "T3 Code Wrapped"`, and `height: <contentHeight>` so the interactive 12-chapter story renders directly inline in the thread.
3. Let the user know they can tap **Begin Story (with Sound)**, tap left/right or press arrow keys, hold to pause, toggle **X Card / Receipt**, shuffle roasts, or open `.t3-wrapped/wrapped.html` in a browser to download retina PNGs or the 10s WebM reel.

## References
- Story choreography, audio design & card specs: [design-system.md](references/design-system.md)
- Dual-source local telemetry schema notes: [schema-notes.md](references/schema-notes.md)
