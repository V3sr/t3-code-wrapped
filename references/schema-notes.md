# T3 Code Local Telemetry Schema Notes

`t3-code-wrapped` combines two strictly read-only local T3 Code data sources inside `~/.t3/userdata/` so users get **complete full-year token accuracy** alongside **T3-exclusive multi-agent orchestration telemetry** — with zero double-counting.

## 1. Full-Year Token Ledger (`usage-scan-cache-v*.json` + `usage-model-rates.json`)
T3 Code maintains a local usage scanner cache (`usage-scan-cache-v17.json`, auto-discovered by highest version number) across all configured provider log roots (Claude accounts, Codex sessions, Grok sessions, etc.) alongside exact per-model token rates (`usage-model-rates.json`).

Compact row format inside `files[path].r`:
```text
[tsMs, modelIdx, sessionIdx, uncachedInput, cacheRead, cacheCreate, output, reasoning, dedupeKey, directCostUsd, ...]
```
- Rows sharing a non-null `dedupeKey` (`col[8]`) are deduplicated (keeping the max token entry per request key).
- Exact API value and prompt-cache savings are calculated directly from `usage-model-rates.json` (plus direct provider-reported cost `col[9]` when present).
- Any provider family **not** present in `usage-scan-cache-v*.json` (for example, Antigravity / Gemini) is cleanly merged from `statev2.sqlite` (`orchestration_v2_projection_provider_turns` joined via `orchestration_v2_projection_run_attempts`) while skipping already-covered families to guarantee **zero double-counting**.

## 2. Orchestration V2 Projections (`statev2.sqlite`, strictly read-only `?mode=ro`)
Never scan `orchestration_events` (append-only raw log); query only materialized V2 projection tables:

| Table | Purpose | Key Columns / JSON Paths |
| :--- | :--- | :--- |
| `projection_projects` | Active workspace projects | `project_id`, `title`, `deleted_at` |
| `orchestration_v2_projection_threads` | Thread metadata, worktrees, YOLO mode | `runtime_mode`, `interaction_mode`, `$.worktreePath`, `$.linkedPullRequest`, `$.settledAt`, `$.createdBy` |
| `orchestration_v2_projection_runs` | Per-run provider, model, timing, status | `provider`, `status`, `requested_at`, `completed_at`, `$.modelSelection.model` |
| `orchestration_v2_projection_provider_turns` + `run_attempts` | Fallback & uncovered-provider token turns | `$.turnTokenUsage.{inputTokens,outputTokens,cachedInputTokens,cacheCreationTokens,reasoningTokens}` |
| `orchestration_v2_projection_subagents` | Native vs. cross-provider delegated subagents | `origin` (`provider_native` vs `app_owned`), `started_at` |
| `orchestration_v2_projection_checkpoints` | Git checkpoints captured per turn | `captured_at` |
| `orchestration_v2_projection_plans` | Structured plans drafted | row count |
| `orchestration_v2_projection_context_transfers` | Cross-provider handoffs & thread forks | `type` (`provider_handoff`, `fork`, `subagent_spawn`, `subagent_result`) |
| `orchestration_v2_projection_thread_item_counts` | Longest marathon thread depth | `MAX(item_count)` |
| `orchestration_v2_projection_messages` | Human vs. agent prompt ratio & aggregate prompt DNA | `role`, `$.createdBy`, `length($.text)` (aggregate counts only; zero raw text exported) |
