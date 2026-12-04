---
name: t3-code-wrapped
description: Generate a Spotify Wrapped-style interactive story deck and viral 1200x675 / 2400x1350 X (Twitter) share card from your local T3 Code history. Runs 100% locally and read-only against ~/.t3/userdata/statev2.sqlite with zero external dependencies and zero network uploads. Use whenever the user asks for "T3 Code Wrapped", "my T3 stats", "year in review", "wrapped card", or "shareable X card" of their T3 Code usage.
license: MIT
---

# T3 Code Wrapped

Generate an interactive, Spotify Wrapped-style story deck and a retina `2400x1350` (16:9) X/Twitter share card straight from the user's local T3 Code database — 100% locally, strictly read-only, with zero dependencies.

## Privacy & Trust Rules (Mandatory)
1. **Strictly read-only**: Never write to or mutate `~/.t3/userdata/statev2.sqlite` or `state.sqlite`.
2. **100% local**: Never upload stats, prompts, or project metadata anywhere.
3. **Privacy-safe by default**: Keep project titles redacted on shareable cards unless the user explicitly asks to reveal project names (`--show-projects`). Never print raw user prompt text.

## Workflow

### 1. Run the Zero-Dependency Extractor & Renderer
Run the bundled CLI from this skill's directory:

```bash
node <skill-dir>/scripts/cli.mjs --out-dir ./.t3-wrapped
```

Optional flags to pass when requested by the user:
- `--year 2026` — scope to a specific calendar year (omit for all-time history)
- `--theme <id>` — `obsidian-rose` (default), `solar-eclipse`, `editorial-zine`, or `chromatic-glass`
- `--view <id>` — `card` (default 16:9 X Share Card Studio) or `deck` (7-slide interactive story deck)
- `--handle "@username"` — personalize the share handle
- `--show-projects` — reveal real project titles locally instead of redacted labels
- `--base-dir <path>` or `--db <path>` — if the user runs T3 Code with a custom `--base-dir`
- `--demo` — run with the anonymized sample dataset if no local T3 database exists yet

*(The CLI automatically uses Node's built-in `node:sqlite` on Node >= 22.5 and falls back seamlessly to `scripts/extract.py` using Python 3's built-in `sqlite3`.)*

### 2. Preview & Render Inline Inside T3 Code
When running inside T3 Code with `html_preview` and `html_render` available:
1. Call `html_preview` with `path: "<abs-path-to>/.t3-wrapped/wrapped.html"` to verify visual fit, zero console errors, and exact `contentHeight`.
2. Call `html_render` with `path: "<abs-path-to>/.t3-wrapped/wrapped.html"`, `title: "T3 Code Wrapped"`, and `height: <contentHeight>` so the interactive X Share Card Studio + 7-Slide Story Deck renders directly inline in the thread.
3. Remind the user they can switch themes live, flip between the **X Share Card** and **7-Slide Deck**, click **Export 2400×1350 PNG**, or open the saved standalone `.html` file in any browser.

### 3. If the User Explicitly Asks for a PNG File on Disk
If the user asks for a standalone `.png` file ready to post on X, either let them click **Export 2400×1350 PNG** in the rendered card or capture the rendered card cleanly to disk and return the absolute `.png` path.

## References
- Visual system & X 1200×675 / 2400×1350 spec: [design-system.md](references/design-system.md)
- T3 Code V2 SQLite projection schema notes: [schema-notes.md](references/schema-notes.md)
