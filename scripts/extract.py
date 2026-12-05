#!/usr/bin/env python3
"""
T3 Code Wrapped — Local Read-Only SQLite Extractor (Python 3 Zero-Dep Fallback)

Produces the exact same JSON schema as scripts/extract.mjs using Python's built-in
sqlite3 module. Opens ~/.t3/userdata/statev2.sqlite strictly read-only (?mode=ro).
"""

import argparse
import json
import os
import re
import sqlite3
import sys
from collections import Counter
from datetime import datetime, timedelta, timezone


def resolve_db_path(base_dir: str, db_path: str | None) -> str:
    if db_path:
        if not os.path.exists(db_path):
            raise FileNotFoundError(f"SQLite database not found at: {db_path}")
        return db_path
    candidates = [
        os.path.join(base_dir, "userdata", "statev2.sqlite"),
        os.path.join(base_dir, "statev2.sqlite"),
        os.path.join(base_dir, "userdata", "state.sqlite"),
        os.path.join(base_dir, "state.sqlite"),
    ]
    for c in candidates:
        if os.path.exists(c):
            return c
    raise FileNotFoundError(f"Could not locate T3 Code SQLite database under {base_dir}")


def normalize_provider(provider_raw: str | None, model_raw: str | None) -> str:
    m = (model_raw or "").lower()
    p = (provider_raw or "").lower()
    if "claude" in m or "claude" in p or "anthropic" in p:
        return "Claude"
    if "gpt" in m or "codex" in m or re.match(r"^o[134](-|$)", m) or "codex" in p or "openai" in p:
        return "Codex"
    if "gemini" in m or "antigravity" in p or "gemini" in p or "google" in p:
        return "Gemini"
    if "grok" in m or "grok" in p or "xai" in p:
        return "Grok"
    if "deepseek" in m or "deepseek" in p:
        return "DeepSeek"
    if "qwen" in m or "qwen" in p:
        return "Qwen"
    if "cursor" in p:
        return "Cursor"
    if "opencode" in p:
        return "OpenCode"
    raw = provider_raw or model_raw or ""
    if not raw:
        return "Other"
    clean = re.split(r"[-_/:]", raw)[0]
    return clean[:1].upper() + clean[1:] if clean else "Other"


def parse_local_dt(iso_str: str | None):
    if not iso_str:
        return None
    try:
        dt = datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
        if dt.tzinfo is not None:
            dt = dt.astimezone()
        return dt
    except Exception:
        return None


def compute_streaks(day_counts: dict[str, int]):
    days = sorted(day_counts.keys())
    if not days:
        return 0, 0, None, 0
    longest = 1
    run = 1
    prev_d = datetime.strptime(days[0], "%Y-%m-%d").date()
    for ds in days[1:]:
        cur_d = datetime.strptime(ds, "%Y-%m-%d").date()
        diff = (cur_d - prev_d).days
        if diff == 1:
            run += 1
            longest = max(longest, run)
        elif diff > 1:
            run = 1
        prev_d = cur_d
    busiest_day = max(day_counts.items(), key=lambda kv: kv[1])
    return len(days), longest, busiest_day[0], busiest_day[1]


def compute_archetype(subagents_total, user_messages, provider_count, top_provider_pct, yolo_pct, night_pct, max_thread_items, plans_count, handoffs):
    ratio = subagents_total / user_messages if user_messages else 0
    if subagents_total >= 300 or ratio >= 0.2:
        return {
            "id": "fleet-admiral",
            "title": "The Fleet Admiral",
            "serifAccent": "Admiral",
            "prefix": "The Fleet",
            "rarity": "TOP 1% ORCHESTRATOR",
            "tagline": "More parallel subagents than most engineering orgs.",
            "traits": [
                f"{subagents_total:,} subagents dispatched across your fleet",
                f"{provider_count} model providers orchestrated under one roof",
                f"{yolo_pct:.1f}% full-access autonomy — zero hand-holding",
            ],
        }
    if provider_count >= 3 and top_provider_pct < 68:
        return {
            "id": "model-polyglot",
            "title": "The Model Polyglot",
            "serifAccent": "Polyglot",
            "prefix": "The Model",
            "rarity": "MULTI-MODEL NATIVE",
            "tagline": "Zero loyalty to one lab. Only loyalty to shipping.",
            "traits": [
                f"{provider_count} distinct AI providers blended into one workflow",
                f"{handoffs} cross-provider context handoffs",
                f"Top provider stayed at {top_provider_pct:.0f}% — true multi-model discipline",
            ],
        }
    if night_pct >= 28:
        return {
            "id": "midnight-architect",
            "title": "The 3 AM Architect",
            "serifAccent": "Architect",
            "prefix": "The 3 AM",
            "rarity": "CERTIFIED NIGHT SHIFT",
            "tagline": "While production sleeps, your worktrees compile.",
            "traits": [
                f"{night_pct:.0f}% of your activity fired between 10 PM and 5 AM",
                f"{plans_count:,} structured plans drafted in the quiet hours",
                "Peak velocity hits long after standup ends",
            ],
        }
    if yolo_pct >= 92:
        return {
            "id": "yolo-commander",
            "title": "The Full-Access Cowboy",
            "serifAccent": "Cowboy",
            "prefix": "The Full-Access",
            "rarity": "NO GUARDRAILS",
            "tagline": "Approval dialogs are just latency with extra steps.",
            "traits": [
                f"{yolo_pct:.1f}% of threads launched in full-access mode",
                "Git checkpoints serve as the only safety net needed",
                "High-trust autonomous execution across every repo",
            ],
        }
    if max_thread_items >= 1500:
        return {
            "id": "deep-diver",
            "title": "The Context Leviathan",
            "serifAccent": "Leviathan",
            "prefix": "The Context",
            "rarity": "DEEP SESSION LEGEND",
            "tagline": "Why start a new thread when the current one has lore?",
            "traits": [
                f"Longest marathon thread hit {max_thread_items:,} items",
                "Prompt caching works overtime keeping your sessions warm",
                "Deep stateful iteration over throwaway one-shots",
            ],
        }
    return {
        "id": "precision-operator",
        "title": "The Precision Operator",
        "serifAccent": "Operator",
        "prefix": "The Precision",
        "rarity": "CLEAN EXECUTION",
        "tagline": "Tight loops, clean worktrees, surgical merges.",
        "traits": [
            "Balanced prompting rhythm with high run completion",
            "Clean multi-project execution inside T3 Code",
            "High signal-to-noise ratio on every agent turn",
        ],
    }


def compute_roasts(tagline, yolo_pct, top_provider, top_provider_pct, provider_count, subagents_total, cache_hit_pct, db_gb, polite_pct, human_msgs, night_pct):
    roasts = []
    if tagline:
        roasts.append(tagline)
    if yolo_pct >= 95:
        roasts.append(f"{yolo_pct}% full-access. You treat approval dialogs like terms of service.")
    elif yolo_pct >= 80:
        roasts.append(f"{yolo_pct}% full-access — trusting git checkpoints more than your own eyes.")
    if top_provider_pct >= 75 and provider_count >= 2:
        roasts.append(f"{top_provider_pct}% {top_provider} loyalist — the other {provider_count - 1} providers are just backup dancers.")
    elif provider_count >= 3 and top_provider_pct < 68:
        roasts.append(f"{provider_count} providers under one roof. Zero lab loyalty, maximum shipping speed.")
    if subagents_total >= 1000:
        roasts.append(f"{subagents_total:,} subagents spawned. Basically a Fortune 500 middle manager now.")
    elif subagents_total >= 100:
        roasts.append(f"{subagents_total:,} subagents dispatched — delegating like a staff engineer.")
    if cache_hit_pct >= 92:
        roasts.append(f"{cache_hit_pct}% prompt cache hit rate. The KV cache owes you a holiday card.")
    if db_gb >= 10:
        roasts.append(f"{db_gb:.1f} GB local SQLite brain. Larger than GTA: San Andreas.")
    elif db_gb >= 2:
        roasts.append(f"{db_gb:.1f} GB of local agent lore sitting quietly in ~/.t3.")
    if polite_pct <= 3 and human_msgs >= 50:
        roasts.append(f'Said "please" in {polite_pct}% of prompts. All business, zero small talk.')
    elif polite_pct >= 18:
        roasts.append(f'Said "please" in {polite_pct}% of prompts — you\'ll be spared in the uprising.')
    if night_pct >= 24:
        roasts.append(f"{night_pct}% of runs fired after 10 PM. Sleep is apparently optional.")
    seen = set()
    out = []
    for r in roasts:
        if r not in seen:
            seen.add(r)
            out.append(r)
    return out


def main():
    parser = argparse.ArgumentParser(description="Extract T3 Code Wrapped telemetry read-only.")
    parser.add_argument("--base-dir", default=os.environ.get("T3_BASE_DIR", os.path.expanduser("~/.t3")))
    parser.add_argument("--db", dest="db_path", default=None)
    parser.add_argument("--year", default=None)
    parser.add_argument("--all-time", action="store_true")
    parser.add_argument("--out", default=None)
    parser.add_argument("--handle", default="")
    args = parser.parse_args()

    filter_year = None if (args.all_time or not args.year or args.year == "all") else int(args.year)
    db_path = resolve_db_path(args.base_dir, args.db_path)
    db_size_bytes = os.path.getsize(db_path)
    con = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    cur = con.cursor()

    tables = {r[0] for r in cur.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    if "orchestration_v2_projection_threads" not in tables:
        raise RuntimeError("No orchestration_v2_projection_threads table found in database.")

    projects = {}
    if "projection_projects" in tables:
        for pid, title in cur.execute("SELECT project_id, title FROM projection_projects WHERE deleted_at IS NULL"):
            projects[pid] = {"name": title or "Untitled Project", "threads": 0, "runs": 0}

    thread_project = {}
    total_threads = worktrees = settled = linked_prs = full_access = approval = plan_mode = agent_created = user_created = 0
    earliest_dt = None
    latest_dt = None

    for row in cur.execute(
        """
        SELECT thread_id, project_id, runtime_mode, interaction_mode, created_at, updated_at,
               json_extract(payload_json, '$.worktreePath'),
               json_extract(payload_json, '$.linkedPullRequest'),
               json_extract(payload_json, '$.settledAt'),
               json_extract(payload_json, '$.createdBy')
        FROM orchestration_v2_projection_threads
        WHERE deleted_at IS NULL
        """
    ):
        dt = parse_local_dt(row[4] or row[5])
        if filter_year and dt and dt.year != filter_year:
            continue
        total_threads += 1
        thread_project[row[0]] = row[1]
        if dt:
            earliest_dt = dt if earliest_dt is None or dt < earliest_dt else earliest_dt
            latest_dt = dt if latest_dt is None or dt > latest_dt else latest_dt
        if row[6]:
            worktrees += 1
        if row[7]:
            linked_prs += 1
        if row[8]:
            settled += 1
        if row[2] in ("full-access", "auto"):
            full_access += 1
        elif row[2] == "approval-required":
            approval += 1
        if row[3] == "plan":
            plan_mode += 1
        if row[9] == "agent":
            agent_created += 1
        elif row[9] == "user":
            user_created += 1
        if row[1] in projects:
            projects[row[1]]["threads"] += 1

    provider_counts = Counter()
    model_counts = Counter()
    status_counts = Counter()
    hour_buckets = [0] * 24
    dow_buckets = [0] * 7
    daily_counts: dict[str, int] = {}
    total_runs = timed_runs = 0
    total_dur_sec = longest_dur_sec = 0.0

    for tid, provider, status, req_at, comp_at, model in cur.execute(
        """
        SELECT thread_id, provider, status, requested_at, completed_at,
               json_extract(payload_json, '$.modelSelection.model')
        FROM orchestration_v2_projection_runs
        """
    ):
        dt = parse_local_dt(req_at or comp_at)
        if filter_year and dt and dt.year != filter_year:
            continue
        total_runs += 1
        fam = normalize_provider(provider, model)
        provider_counts[fam] += 1
        if model:
            model_counts[model] += 1
        status_counts[status or "unknown"] += 1
        pid = thread_project.get(tid)
        if pid in projects:
            projects[pid]["runs"] += 1
        if dt:
            hour_buckets[dt.hour] += 1
            dow_buckets[(dt.weekday() + 1) % 7] += 1  # Sun=0
            dk = dt.strftime("%Y-%m-%d")
            daily_counts[dk] = daily_counts.get(dk, 0) + 1
            earliest_dt = dt if earliest_dt is None or dt < earliest_dt else earliest_dt
            latest_dt = dt if latest_dt is None or dt > latest_dt else latest_dt
        if req_at and comp_at:
            d1 = parse_local_dt(req_at)
            d2 = parse_local_dt(comp_at)
            if d1 and d2:
                dur = (d2 - d1).total_seconds()
                if 0 < dur < 12 * 3600:
                    total_dur_sec += dur
                    timed_runs += 1
                    longest_dur_sec = max(longest_dur_sec, dur)

    provider_turns = input_tokens = output_tokens = cached_tokens = cache_write_tokens = reasoning_tokens = 0
    if "orchestration_v2_projection_provider_turns" in tables:
        yc = f"WHERE substr(COALESCE(started_at, completed_at), 1, 4) = '{filter_year}'" if filter_year else ""
        r = cur.execute(
            f"""
            SELECT
              COUNT(*),
              SUM(COALESCE(json_extract(payload_json, '$.turnTokenUsage.inputTokens'), json_extract(payload_json, '$.tokenUsage.inputTokens'), 0)),
              SUM(COALESCE(json_extract(payload_json, '$.turnTokenUsage.outputTokens'), json_extract(payload_json, '$.tokenUsage.outputTokens'), 0)),
              SUM(COALESCE(json_extract(payload_json, '$.turnTokenUsage.cachedInputTokens'), json_extract(payload_json, '$.tokenUsage.cachedInputTokens'), 0)),
              SUM(COALESCE(json_extract(payload_json, '$.turnTokenUsage.cacheCreationTokens'), 0)),
              SUM(COALESCE(json_extract(payload_json, '$.turnTokenUsage.reasoningTokens'), json_extract(payload_json, '$.tokenUsage.reasoningOutputTokens'), 0))
            FROM orchestration_v2_projection_provider_turns {yc}
            """
        ).fetchone()
        if r:
            provider_turns, input_tokens, output_tokens, cached_tokens, cache_write_tokens, reasoning_tokens = [int(x or 0) for x in r]

    total_tokens = input_tokens + output_tokens
    fresh_input = max(0, input_tokens - cached_tokens - cache_write_tokens)
    cache_hit_pct = min(100.0, (cached_tokens / input_tokens) * 100.0) if input_tokens else 0.0
    est_usd = round((fresh_input / 1e6) * 3.0 + (cache_write_tokens / 1e6) * 3.75 + (cached_tokens / 1e6) * 0.30 + (output_tokens / 1e6) * 15.0)
    est_saved_usd = round((cached_tokens / 1e6) * 2.70)

    sub_native = sub_delegated = 0
    if "orchestration_v2_projection_subagents" in tables:
        yc = f"WHERE substr(COALESCE(started_at, updated_at), 1, 4) = '{filter_year}'" if filter_year else ""
        for origin, cnt in cur.execute(f"SELECT origin, COUNT(*) FROM orchestration_v2_projection_subagents {yc} GROUP BY origin"):
            if origin == "app_owned":
                sub_delegated += int(cnt or 0)
            else:
                sub_native += int(cnt or 0)
    sub_total = sub_native + sub_delegated

    checkpoints = 0
    if "orchestration_v2_projection_checkpoints" in tables:
        yc = f"WHERE substr(captured_at, 1, 4) = '{filter_year}'" if filter_year else ""
        checkpoints = int(cur.execute(f"SELECT COUNT(*) FROM orchestration_v2_projection_checkpoints {yc}").fetchone()[0] or 0)

    plans = int(cur.execute("SELECT COUNT(*) FROM orchestration_v2_projection_plans").fetchone()[0] or 0) if "orchestration_v2_projection_plans" in tables else 0

    handoffs = forks = transfers_total = 0
    if "orchestration_v2_projection_context_transfers" in tables:
        for ttype, cnt in cur.execute("SELECT type, COUNT(*) FROM orchestration_v2_projection_context_transfers GROUP BY type"):
            c = int(cnt or 0)
            transfers_total += c
            if ttype == "provider_handoff":
                handoffs += c
            elif ttype == "fork":
                forks += c

    max_items = 0
    if "orchestration_v2_projection_thread_item_counts" in tables:
        max_items = int(cur.execute("SELECT MAX(item_count) FROM orchestration_v2_projection_thread_item_counts").fetchone()[0] or 0)

    sched_active = sched_runs = 0
    if "scheduled_tasks" in tables:
        sr = cur.execute("SELECT SUM(CASE WHEN enabled = 1 THEN 1 ELSE 0 END), SUM(COALESCE(run_count, 0)) FROM scheduled_tasks").fetchone()
        sched_active, sched_runs = int(sr[0] or 0), int(sr[1] or 0)

    human_msgs = agent_prompt_msgs = asst_msgs = polite = urgent = cont = total_chars = 0
    sample_n = 1
    if "orchestration_v2_projection_messages" in tables:
        for role, cb, cnt in cur.execute(
            "SELECT role, json_extract(payload_json, '$.createdBy'), COUNT(*) FROM orchestration_v2_projection_messages GROUP BY role, 2"
        ):
            c = int(cnt or 0)
            if role == "assistant":
                asst_msgs += c
            elif role == "user":
                if cb == "agent":
                    agent_prompt_msgs += c
                else:
                    human_msgs += c
        rows = cur.execute(
            """
            SELECT length(json_extract(payload_json, '$.text')), lower(substr(json_extract(payload_json, '$.text'), 1, 300))
            FROM orchestration_v2_projection_messages
            WHERE role = 'user'
              AND COALESCE(json_extract(payload_json, '$.createdBy'), 'user') = 'user'
              AND json_extract(payload_json, '$.text') IS NOT NULL
              AND length(json_extract(payload_json, '$.text')) > 0
            ORDER BY created_at DESC LIMIT 5000
            """
        ).fetchall()
        sample_n = max(1, len(rows))
        for ln, head in rows:
            total_chars += int(ln or 0)
            h = head or ""
            if re.search(r"\b(please|pls|thanks|thank you|appreciate|ty)\b", h):
                polite += 1
            if re.search(r"\b(fix|broken|bug|error|undo|revert|wrong|nope|stop|fail)\b", h):
                urgent += 1
            if re.match(r"^(continue|go on|keep going|proceed|yes|yep|yeah|ok|okay|lgtm|do it|go ahead)\b", h.strip()):
                cont += 1
    user_msgs = human_msgs or agent_prompt_msgs

    con.close()

    providers = [
        {"name": name, "runs": cnt, "sharePct": round((cnt / total_runs) * 100, 1) if total_runs else 0}
        for name, cnt in provider_counts.most_common()
    ]
    top_models = [
        {"model": m, "provider": normalize_provider("", m), "runs": cnt, "sharePct": round((cnt / total_runs) * 100, 1) if total_runs else 0}
        for m, cnt in model_counts.most_common(8)
    ]
    top_projects = [
        {
            "name": p["name"],
            "redactedName": f"Project {chr(65 + idx)}",
            "runs": p["runs"],
            "threads": p["threads"],
            "sharePct": round((p["runs"] / total_runs) * 100, 1) if total_runs else 0,
        }
        for idx, p in enumerate(
            sorted([v for v in projects.values() if v["runs"] > 0 or v["threads"] > 0], key=lambda x: (x["runs"], x["threads"]), reverse=True)[:6]
        )
    ]

    active_days, longest_streak, busiest_day, busiest_runs = compute_streaks(daily_counts)
    end_date = latest_dt.date() if latest_dt else datetime.now().date()
    heatmap = []
    for i in range(83, -1, -1):
        d = end_date - timedelta(days=i)
        dk = d.strftime("%Y-%m-%d")
        heatmap.append({"date": dk, "count": daily_counts.get(dk, 0)})

    peak_hour = max(range(24), key=lambda h: hour_buckets[h])
    night_runs = sum(hour_buckets[h] for h in (22, 23, 0, 1, 2, 3, 4))
    night_pct = round((night_runs / total_runs) * 100, 1) if total_runs else 0.0
    rt_total = full_access + approval
    yolo_pct = round((full_access / rt_total) * 100, 1) if rt_total else 0.0
    completed = status_counts.get("completed", 0)
    completion_pct = round((completed / total_runs) * 100, 1) if total_runs else 0.0
    active_year = filter_year or (latest_dt.year if latest_dt else datetime.now().year)

    archetype = compute_archetype(
        sub_total, user_msgs, len(providers), providers[0]["sharePct"] if providers else 100, yolo_pct, night_pct, max_items, plans, handoffs
    )

    roasts = compute_roasts(
        archetype["tagline"],
        yolo_pct,
        providers[0]["name"] if providers else "Claude",
        providers[0]["sharePct"] if providers else 100,
        len(providers),
        sub_total,
        round(cache_hit_pct, 1),
        round(db_size_bytes / 1e9, 2),
        round((polite / sample_n) * 100, 1),
        human_msgs,
        night_pct,
    )

    stats = {
        "schemaVersion": 1,
        "generatedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "period": {
            "label": str(active_year),
            "allTime": filter_year is None,
            "earliestDate": earliest_dt.strftime("%Y-%m-%d") if earliest_dt else None,
            "latestDate": latest_dt.strftime("%Y-%m-%d") if latest_dt else None,
        },
        "profile": {
            "handle": args.handle,
            "dbSizeGb": round(db_size_bytes / 1e9, 2),
        },
        "headline": {
            "totalTokens": total_tokens,
            "inputTokens": input_tokens,
            "freshInputTokens": fresh_input,
            "cachedInputTokens": cached_tokens,
            "cacheCreationTokens": cache_write_tokens,
            "outputTokens": output_tokens,
            "reasoningTokens": reasoning_tokens,
            "cacheHitRatePct": round(cache_hit_pct, 1),
            "estimatedApiUsd": est_usd,
            "estimatedCacheSavedUsd": est_saved_usd,
            "totalRuns": total_runs,
            "completedRuns": completed,
            "completionRatePct": completion_pct,
            "providerTurns": provider_turns,
            "totalThreads": total_threads,
            "activeProjects": len(projects),
        },
        "fleet": {
            "subagentsTotal": sub_total,
            "subagentsNative": sub_native,
            "subagentsDelegated": sub_delegated,
            "worktreeThreads": worktrees,
            "checkpointsCount": checkpoints,
            "plansCount": plans,
            "settledThreads": settled,
            "linkedPrThreads": linked_prs,
            "crossProviderHandoffs": handoffs,
            "threadForks": forks,
            "contextTransfersTotal": transfers_total,
            "scheduledTasksActive": sched_active,
            "scheduledTaskRuns": sched_runs,
            "agentCreatedThreads": agent_created,
            "userCreatedThreads": user_created,
            "leverageRatio": round((total_runs + sub_total) / human_msgs, 1) if human_msgs else 0,
            "tokensPerPrompt": round(total_tokens / human_msgs) if human_msgs else 0,
        },
        "arena": {
            "providers": providers,
            "topModels": top_models,
            "topModel": top_models[0]["model"] if top_models else "unknown",
            "topProvider": providers[0]["name"] if providers else "unknown",
        },
        "rhythm": {
            "hourBuckets": hour_buckets,
            "dowBuckets": dow_buckets,
            "peakHour": peak_hour,
            "nightSharePct": night_pct,
            "activeDays": active_days,
            "longestStreakDays": longest_streak,
            "busiestDay": busiest_day,
            "busiestDayRuns": busiest_runs,
            "totalAgentHours": round(total_dur_sec / 3600.0, 1),
            "avgRunSeconds": round(total_dur_sec / timed_runs) if timed_runs else 0,
            "longestRunMinutes": round(longest_dur_sec / 60.0),
            "heatmap": heatmap,
        },
        "dna": {
            "yoloPct": yolo_pct,
            "fullAccessThreads": full_access,
            "approvalThreads": approval,
            "planModeThreads": plan_mode,
            "humanMessages": human_msgs,
            "agentPromptMessages": agent_prompt_msgs,
            "userMessages": user_msgs,
            "assistantMessages": asst_msgs,
            "avgPromptChars": round(total_chars / sample_n),
            "politePct": round((polite / sample_n) * 100, 1),
            "urgentPct": round((urgent / sample_n) * 100, 1),
            "continuePct": round((cont / sample_n) * 100, 1),
            "maxThreadItems": max_items,
        },
        "topProjects": top_projects,
        "archetype": archetype,
        "roasts": roasts,
    }

    payload = json.dumps(stats, indent=2)
    if args.out:
        os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
        with open(args.out, "w", encoding="utf-8") as f:
            f.write(payload)
    else:
        sys.stdout.write(payload + "\n")


if __name__ == "__main__":
    main()
