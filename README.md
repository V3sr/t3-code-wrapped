# T3 Code Wrapped

**Spotify Wrapped for [T3 Code](https://github.com/pingdotgg/t3code)** — a zero-dependency, 100% local agent skill & CLI that turns your local `statev2.sqlite` history into an interactive 7-slide story deck and a retina **2400×1350 (16:9) X/Twitter share card**.

> **Privacy Pledge:** Runs 100% offline. Opens `~/.t3/userdata/statev2.sqlite` strictly read-only (`?mode=ro`). Zero servers, zero telemetry, zero raw prompts exported, and project names are redacted by default for safe X posting.

---

## Why T3 Code Wrapped Hits Different

Single-agent wrapped tools only see one CLI. **T3 Code sits across your entire multi-model stack** — unlocking metrics no single-provider wrapped can show:

- **Multi-Model Arena** — Your exact run split across **Claude, Codex/GPT, Gemini, and Grok**, top MVP model, and cross-provider context handoffs.
- **Honest Token Accounting** — Distinguishes cached input reads, fresh input, cache writes, output, and reasoning tokens (no double-counting!) plus estimated prompt-cache savings.
- **The Agent Fleet** — Native vs. cross-provider delegated subagents, isolated git worktrees spun up, git checkpoints captured, plans drafted, and your **Human-to-Agent Leverage Ratio**.
- **Circadian Cadence & Streaks** — 24-hour activity spectrum, 12-week heatmap, peak flow hour, longest streak, busiest day, and total parallel agent-hours.
- **Prompt DNA & Archetype** — Your **Full-Access YOLO Score**, politeness/urgency pulse, longest marathon thread, local SQLite brain size, and a deterministic developer archetype (*The Fleet Admiral*, *The Model Polyglot*, *The 3 AM Architect*, *The Full-Access Cowboy*, *The Context Leviathan*, or *The Precision Operator*).
- **4 Curated Visual Themes** — Switch live between **Obsidian Rose** (T3 signature), **Solar Eclipse**, **Editorial Zine** (tactile print), and **Chromatic Glass** — with one-click **2400×1350 Retina PNG Export** and **Copy X Post**.

---

## Quick Start

### Option 1: Install as an Agent Skill (Recommended)

```bash
npx skills add <your-github-handle>/t3-code-wrapped
```

Then in any **T3 Code** thread, just ask:

> *"Generate my T3 Code Wrapped"*

Your agent runs the local extractor and renders the interactive Share Card Studio + 7-Slide Deck **inline right inside your thread**.

### Option 2: Run Directly with Node (Zero `npm install` Needed)

Requires Node >= 22.5 (uses built-in `node:sqlite`) or Python 3 (automatic built-in `sqlite3` fallback):

```bash
git clone https://github.com/<your-github-handle>/t3-code-wrapped.git
cd t3-code-wrapped

# Generate from your local ~/.t3/userdata/statev2.sqlite
node scripts/cli.mjs

# Or preview immediately with anonymized demo data
node scripts/cli.mjs --demo
```

Open `.t3-wrapped/wrapped.html` in your browser to explore all 7 slides, switch themes, and export your `2400×1350` PNG card for X.

---

## CLI Options

| Flag | Description | Default |
| :--- | :--- | :--- |
| `--demo` | Render with anonymized demo dataset (`examples/demo-stats.json`) | `false` |
| `--year <YYYY>` | Filter telemetry to a specific calendar year | All time |
| `--theme <id>` | `obsidian-rose` \| `solar-eclipse` \| `editorial-zine` \| `chromatic-glass` | `obsidian-rose` |
| `--view <id>` | `card` (16:9 X Share Card) \| `deck` (7-Slide Story) | `card` |
| `--handle <@name>` | Display handle for X card exports | `@t3-builder` |
| `--show-projects` | Show project titles instead of redacted labels | Redacted (`false`) |
| `--base-dir <path>` | Custom T3 Code base directory | `~/.t3` |
| `--db <path>` | Explicit path to `statev2.sqlite` | Auto-detected |
| `--out-dir <path>` | Output directory for `stats.json` and `wrapped.html` | `./.t3-wrapped` |

---

## Repository Structure

```text
t3-code-wrapped/
├── SKILL.md                     # Agent Skill spec (compatible with `npx skills add`)
├── scripts/
│   ├── cli.mjs                  # Zero-dep CLI orchestrator (Node + Python fallback)
│   ├── extract.mjs              # Read-only Node `node:sqlite` extractor (<2s on multi-GB DBs)
│   ├── extract.py               # Read-only Python 3 `sqlite3` fallback extractor
│   └── render.mjs               # Compiles JSON stats into self-contained HTML
├── templates/
│   └── wrapped.html             # Interactive 7-slide deck + 16:9 X Card Studio + Canvas PNG export
├── references/
│   ├── design-system.md         # Visual tokens, mesh gradients, typography, and X card spec
│   └── schema-notes.md          # T3 Code Orchestration V2 SQLite projection schema notes
└── examples/
    └── demo-stats.json          # Anonymized fixture for instant demos & testing
```

---

## Performance & Architecture

T3 Code's `statev2.sqlite` can easily grow past 10+ GB on heavy multi-agent workflows. Rather than scanning the append-only `orchestration_events` table, `t3-code-wrapped` queries only the fast materialized **Orchestration V2 projection tables** (`orchestration_v2_projection_threads`, `runs`, `provider_turns`, `subagents`, `checkpoints`, `plans`, `context_transfers`, `messages`) in read-only mode — completing in **~1–2 seconds even on 15+ GB databases**.

---

## License

MIT
