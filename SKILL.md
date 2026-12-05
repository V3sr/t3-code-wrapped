---
name: t3-code-wrapped
description: Generate a Spotify Wrapped-style interactive 7-slide story deck, viral 16:9 X share card (2400x1350 PNG), 9:16 collectible agent receipt (1080x1920 PNG), and 10-second 60fps animated X video reel (WebM) from your local T3 Code history. Runs 100% locally and read-only against ~/.t3/userdata/statev2.sqlite with zero external dependencies and zero network uploads. Use whenever the user asks for "T3 Code Wrapped", "my T3 stats", "year in review", "agent receipt", "wrapped video", or "shareable X card".
license: MIT
---

# T3 Code Wrapped

Generate an interactive, Spotify Wrapped-style experience — **16:9 X Share Card**, **9:16 Collectible Agent Receipt**, **7-Slide Interactive Story Deck**, and **10-Second 60fps Animated X Reel** — directly from the user's local T3 Code database with zero dependencies and zero uploads.

## Privacy & Trust Rules (Mandatory)
1. **Strictly read-only**: Never write to or mutate `~/.t3/userdata/statev2.sqlite` or `state.sqlite`.
2. **100% local**: Never upload stats, prompts, or project metadata anywhere.
3. **Privacy-safe by default**: Keep project titles redacted on shareable cards unless the user explicitly passes `--show-projects`. Never emit raw prompt text.

## Workflow

### 1. Run the Zero-Dependency Extractor & Renderer
Run the bundled CLI from this skill's directory:

```bash
node <skill-dir>/scripts/cli.mjs --out-dir ./.t3-wrapped
```

Optional flags:
- `--year 2026` — scope telemetry to one calendar year (omit for all-time history)
- `--theme <id>` — `obsidian-rose` (default), `solar-eclipse`, `editorial-zine`, or `chromatic-glass`
- `--view <id>` — `card` (default 16:9 X Card), `receipt` (9:16 Agent Receipt), or `deck` (7-Slide Story Deck)
- `--handle "@username"` — personalize the handle badge on cards, receipts, and video reels
- `--show-projects` — reveal real project titles locally instead of redacted labels
- `--base-dir <path>` or `--db <path>` — for custom T3 Code `--base-dir` installations
- `--demo` — run with the anonymized sample dataset if no local T3 database exists yet

*(Uses Node's built-in `node:sqlite` on Node >= 22.5 with automatic fallback to `scripts/extract.py` via Python 3's built-in `sqlite3`.)*

### 2. Preview & Render Inline Inside T3 Code
When running inside T3 Code with `html_preview` and `html_render` available:
1. Call `html_preview` with `path: "<abs-path-to>/.t3-wrapped/wrapped.html"` to verify visual fit, zero console errors, and exact `contentHeight`.
2. Call `html_render` with `path: "<abs-path-to>/.t3-wrapped/wrapped.html"`, `title: "T3 Code Wrapped"`, and `height: <contentHeight>` so the interactive Studio renders directly inline in the thread.
3. Let the user know they can switch between **X Card / Receipt / Deck**, toggle all **4 themes**, click **Shuffle Roast**, type their `@handle`, or click **Export PNG** / **10s X Reel (WebM)**.

### 3. Standalone Shareable File Export
If the user explicitly asks for a ready-to-post `.png` or `.webm` file on disk, point them to the saved `.t3-wrapped/wrapped.html` (one-click 2400×1350 PNG, 1080×1920 Receipt PNG, or 10s 60fps WebM export) or capture a static PNG directly to disk and return its absolute path.

## References
- Visual system, 16:9 X Card, 9:16 Receipt & 10s Reel specs: [design-system.md](references/design-system.md)
- T3 Code V2 SQLite projection schema notes: [schema-notes.md](references/schema-notes.md)
