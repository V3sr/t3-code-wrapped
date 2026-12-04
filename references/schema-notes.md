# T3 Code SQLite Schema Notes

`t3-code-wrapped` reads `~/.t3/userdata/statev2.sqlite` strictly in read-only mode (`?mode=ro` / `{ readOnly: true }`).

## Fast Projection Tables Used
Never scan `orchestration_events` (append-only raw event log); query the materialized V2 projection tables instead:

| Table | Purpose | Key Columns / JSON Paths |
| :--- | :--- | :--- |
| `projection_projects` | Active workspace projects | `project_id`, `title`, `deleted_at` |
| `orchestration_v2_projection_threads` | Thread metadata, worktrees, YOLO mode | `runtime_mode`, `interaction_mode`, `$.modelSelection.model`, `$.worktreePath`, `$.linkedPullRequest`, `$.settledAt`, `$.createdBy` |
| `orchestration_v2_projection_runs` | Per-run provider, model, timing, status | `provider`, `status`, `requested_at`, `completed_at`, `$.modelSelection.model` |
| `orchestration_v2_projection_provider_turns` | Turn-level token accounting | `$.turnTokenUsage.{inputTokens,outputTokens,cachedInputTokens,cacheCreationTokens,reasoningTokens}` (fallback: `$.tokenUsage.*`) |
| `orchestration_v2_projection_subagents` | Native vs. cross-provider delegated subagents | `origin` (`provider_native` vs `app_owned`), `provider`, `started_at` |
| `orchestration_v2_projection_checkpoints` | Git checkpoints captured per turn | `captured_at` |
| `orchestration_v2_projection_plans` | Structured plans drafted | row count |
| `orchestration_v2_projection_context_transfers` | Cross-provider handoffs & thread forks | `type` (`provider_handoff`, `fork`, `subagent_spawn`, `subagent_result`) |
| `orchestration_v2_projection_thread_item_counts` | Longest marathon thread depth | `MAX(item_count)` |
| `orchestration_v2_projection_messages` | Human vs. agent prompt ratio & aggregate prompt DNA | `role`, `$.createdBy`, `length($.text)` (sampled aggregate counters only; no raw text exported) |

## Token Accounting Semantics
In T3 Code V2 `turnTokenUsage`:
- `inputTokens` is cumulative across API calls in the turn and **already includes** `cachedInputTokens` and `cacheCreationTokens`.
- Therefore `totalTokens = inputTokens + outputTokens` (never add `cachedInputTokens` on top of `inputTokens`).
- `freshInputTokens = max(0, inputTokens - cachedInputTokens - cacheCreationTokens)`.
- `cacheHitRatePct = (cachedInputTokens / inputTokens) * 100`.
