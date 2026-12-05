<div align="center">

# T3 Code Wrapped

**Spotify Wrapped for [T3 Code](https://github.com/pingdotgg/t3code)** — interactive 7-slide story deck, viral 16:9 X share card, 9:16 collectible agent receipt, and 10-second 60fps animated X video reel.

**Zero dependencies. 100% local. Strictly read-only.**

[![CI](https://github.com/V3sr/t3-code-wrapped/actions/workflows/ci.yml/badge.svg)](https://github.com/V3sr/t3-code-wrapped/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-f43f8e.svg)](LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-10b981.svg)](#quick-start)
[![Local Only](https://img.shields.io/badge/Privacy-100%25%20Local%20%C2%B7%20Read--Only-8b5cf6.svg)](#privacy--trust-guarantee)

<br />

<img src="assets/hero-obsidian-rose.png" alt="T3 Code Wrapped — Obsidian Rose 16:9 X Share Card" width="100%" />

</div>

---

## Install in 5 Seconds

### Option 1: Install as a T3 Code Agent Skill *(Recommended)*

```bash
npx skills add V3sr/t3-code-wrapped
```

Then in any **T3 Code** thread, simply ask:

> *"Generate my T3 Code Wrapped"*

Your agent extracts your local telemetry read-only in ~1 second and renders the interactive **X Share Card Studio, 9:16 Receipt, and 7-Slide Story Deck** right inline inside your thread.

### Option 2: Run Instantly via `npx` *(Zero Clone, Zero `npm install`)*

```bash
# Run against your local ~/.t3/userdata/statev2.sqlite
npx github:V3sr/t3-code-wrapped

# Or preview immediately with anonymized demo data
npx github:V3sr/t3-code-wrapped --demo
```

Open `.t3-wrapped/wrapped.html` in any browser to switch themes, shuffle roasts, type your `@handle`, and export a **2400×1350 PNG**, **1080×1920 Receipt PNG**, or **10s 60fps WebM X Reel**.

---

## Showcase: 4 Curated Themes + 3 Formats + 10s X Reel

<table>
  <tr>
    <td width="50%">
      <img src="assets/theme-editorial-zine.png" alt="Editorial Zine theme — light tactile print aesthetic" />
      <p align="center"><sub><b>Editorial Zine</b> — archival paper &amp; signal red engineered to stop dark-mode X feeds</sub></p>
    </td>
    <td width="50%">
      <img src="assets/theme-solar-eclipse.png" alt="Solar Eclipse theme — warm atmospheric horizon glow" />
      <p align="center"><sub><b>Solar Eclipse</b> — molten tangerine &amp; gold horizon glow (plus <b>Prism</b> cobalt glass)</sub></p>
    </td>
  </tr>
  <tr>
    <td width="58%" valign="middle">
      <img src="assets/deck-cover.png" alt="7-Slide Interactive Wrapped Story Deck" />
      <p align="center"><sub><b>7-Slide Story Deck</b> — keyboard &amp; click navigation across tokens, model arena, fleet, cadence, prompt DNA &amp; archetype</sub></p>
    </td>
    <td width="42%" valign="middle" align="center">
      <img src="assets/receipt-obsidian.png" alt="9:16 Collectible T3 Code Receipt Card" width="260" />
      <p align="center"><sub><b>9:16 Agent Receipt</b> — retina 1080×1920 PNG for X quote-tweets, Discord &amp; Stories</sub></p>
    </td>
  </tr>
</table>

---

## Why T3 Code Wrapped Hits Different

Single-agent wrappers only see one CLI. **T3 Code orchestrates your entire multi-model stack** — unlocking metrics no single-provider wrapped can show:

- **Multi-Model Arena** — Your exact run split across **Claude, Codex/GPT, Gemini, and Grok**, top MVP model, completion rate, and cross-provider context handoffs.
- **Honest, Cache-Aware Token Math** — Combines T3 Code's full-year `usage-scan-cache-v*.json` (deduped by request key) and exact `usage-model-rates.json` pricing with `statev2.sqlite` for any unscanned providers (like Antigravity/Gemini) — zero double-counting, exact **cache hit %, output, reasoning tokens**, and **estimated prompt-cache savings**.
- **The Agent Fleet & Leverage Ratio** — Native vs. cross-provider delegated subagents, isolated git worktrees spun up, git checkpoints captured, plans drafted, and **runs + subagents triggered per human prompt**.
- **Circadian Cadence & Streaks** — 24-hour spectrum, 12-week glowing heatmap, peak flow hour, night-shift %, longest streak, busiest day, and total parallel agent-hours.
- **Shuffleable Data-Backed Roasts** — Click **Shuffle Roast** to cycle through witty quips generated from your real habits (e.g. *98% YOLO full-access*, *80%+ single-provider loyalty*, *97% KV cache hit rate*, *17 GB local SQLite brain*, or *1% "please" politeness*).
- **10-Second 60fps X Video Reel** — One-click client-side Canvas2D + `MediaRecorder` (`1280×720` @ 60fps WebM) with animated token odometer, sweeping model arena race bars, fleet burst, and archetype end-card — zero FFmpeg required.

---

## Developer Archetypes

Computed deterministically from your local orchestration ratios:

| Archetype | Badge | Trigger Signal |
| :--- | :--- | :--- |
| **The Fleet Admiral** | `TOP 1% ORCHESTRATOR` | Heavy parallel subagent & cross-provider delegation |
| **The Model Polyglot** | `MULTI-MODEL NATIVE` | 3+ providers balanced without single-lab lock-in |
| **The 3 AM Architect** | `CERTIFIED NIGHT SHIFT` | High late-night (10 PM–5 AM) shipping velocity |
| **The Full-Access Cowboy** | `NO GUARDRAILS` | 92%+ threads launched in full-access YOLO mode |
| **The Context Leviathan** | `DEEP SESSION LEGEND` | Ultra-long marathon threads & heavy cache reuse |
| **The Precision Operator** | `CLEAN EXECUTION` | Disciplined, high-completion multi-project loops |

---

## CLI Options

Requires **Node >= 22.5** (built-in `node:sqlite`) or **Python 3** (automatic built-in `sqlite3` fallback). Zero external packages.

| Flag | Description | Default |
| :--- | :--- | :--- |
| `--demo` | Render using anonymized fixture (`examples/demo-stats.json`) | `false` |
| `--year <YYYY>` | Filter telemetry to a single calendar year | All time |
| `--theme <id>` | `obsidian-rose` \| `solar-eclipse` \| `editorial-zine` \| `chromatic-glass` | `obsidian-rose` |
| `--view <id>` | `card` (16:9 X Card) \| `receipt` (9:16 Receipt) \| `deck` (7 Slides) | `card` |
| `--handle <@name>` | Personalize the handle badge on cards, receipts & reels | *(editable inline)* |
| `--show-projects` | Reveal real project names locally instead of redacted labels | Redacted (`false`) |
| `--base-dir <path>` | Custom T3 Code base directory | `~/.t3` |
| `--db <path>` | Explicit path to `statev2.sqlite` | Auto-detected |
| `--out-dir <path>` | Output directory for `stats.json` and `wrapped.html` | `./.t3-wrapped` |

---

## Privacy & Trust Guarantee

- **Strictly Read-Only:** Opens `~/.t3/userdata/statev2.sqlite` with `{ readOnly: true }` / `?mode=ro`. Never writes to or locks T3 Code's database.
- **Zero Network Uploads:** Every query, PNG export, and 10s WebM video recording runs 100% locally on your machine.
- **Safe for X by Default:** Raw prompts and workspace file paths are never exported, and project titles stay redacted unless you explicitly toggle them on.
- **Blazing Fast on Multi-GB DBs:** Queries only T3 Code's materialized Orchestration V2 projection tables (`orchestration_v2_projection_*`) instead of scanning `orchestration_events` — finishing in **~1–2 seconds even on 15+ GB databases**.

---

## Repository Structure

```text
t3-code-wrapped/
├── SKILL.md                     # Agent Skill spec (compatible with `npx skills add`)
├── scripts/
│   ├── cli.mjs                  # Zero-dep CLI orchestrator (Node + Python fallback)
│   ├── extract.mjs              # Read-only Node `node:sqlite` extractor
│   ├── extract.py               # Read-only Python 3 `sqlite3` fallback extractor
│   └── render.mjs               # Compiles JSON stats into self-contained HTML
├── templates/
│   └── wrapped.html             # X Card + 9:16 Receipt + 7-Slide Deck + PNG & WebM exporters
├── references/
│   ├── design-system.md         # Visual tokens, 16:9 / 9:16 / 10s reel design specs
│   └── schema-notes.md          # T3 Code V2 SQLite projection schema notes
├── examples/
│   └── demo-stats.json          # Anonymized dataset for demos & CI
└── assets/                      # Demo screenshots for README
```

---

## License

MIT © [V3sr](https://github.com/V3sr)
