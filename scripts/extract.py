#!/usr/bin/env python3
"""
T3 Code Wrapped — Local Read-Only Extractor (Python 3 Zero-Dep Fallback)

Matches scripts/extract.mjs schema v2: combines ~/.t3/userdata/usage-scan-cache-v*.json
+ usage-model-rates.json (full-year deduped token telemetry & exact pricing) with
~/.t3/userdata/statev2.sqlite (orchestration fleet + uncovered providers such as Gemini).
Strictly read-only. Zero network calls.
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


def find_latest_usage_cache(userdata_dir: str) -> str | None:
    if not os.path.isdir(userdata_dir):
        return None
    best, best_ver = None, -1
    for name in os.listdir(userdata_dir):
        m = re.match(r"^usage-scan-cache-v(\d+)\.json$", name, re.I)
        if m:
            ver = int(m.group(1))
            if ver > best_ver:
                best_ver = ver
                best = os.path.join(userdata_dir, name)
    return best


def load_model_rates(userdata_dir: str):
    p = os.path.join(userdata_dir, "usage-model-rates.json")
    if not os.path.exists(p):
        return None
    try:
        with open(p, "r", encoding="utf-8") as f:
            raw = json.load(f)
        return raw.get("document", raw) if isinstance(raw, dict) else None
    except Exception:
        return None


def lookup_rate(rates_doc, model_name: str):
    if not rates_doc or not model_name:
        return None
    for key in (model_name, f"anthropic/{model_name}", f"openai/{model_name}", f"google/{model_name}", f"xai/{model_name}"):
        if key in rates_doc:
            return rates_doc[key]
    return None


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


SAFE_SIGNATURE_VOCAB = {
    "fix", "build", "check", "test", "update", "create", "clean", "verify", "refactor",
    "optimize", "polish", "deploy", "push", "commit", "merge", "ship", "debug", "audit",
    "review", "design", "research", "plan", "implement", "improve", "upgrade", "redesign",
    "prototype", "export", "render", "animate", "style", "layout", "mobile", "desktop",
    "local", "redo", "retry", "continue", "proceed", "stop", "undo", "revert", "please",
    "thanks", "explain", "compare", "analyze", "search", "automate", "sync", "delete",
    "launch", "install", "setup", "script", "skill", "agent", "subagent", "worktree",
    "branch", "repo", "readme", "video", "audio", "theme", "story", "wrapped", "receipt",
}
MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def build_monthly_series(daily_calls: dict[str, int], daily_toks: dict[str, int]):
    mc = Counter()
    mt = Counter()
    for dk, c in daily_calls.items():
        mc[dk[:7]] += c
    for dk, t in daily_toks.items():
        mt[dk[:7]] += t
    keys = sorted(set(mc.keys()) | set(mt.keys()))
    if not keys:
        return []
    sy, sm = map(int, keys[0].split("-"))
    ey, em = map(int, keys[-1].split("-"))
    out = []
    y, m = sy, sm
    while y < ey or (y == ey and m <= em):
        ym = f"{y}-{m:02d}"
        out.append({"month": ym, "label": MONTH_SHORT[m - 1], "tokens": mt.get(ym, 0), "calls": mc.get(ym, 0)})
        m += 1
        if m > 12:
            m = 1
            y += 1
        if len(out) > 24:
            break
    return out[-12:]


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


def parse_local_ms(ts_ms):
    if not isinstance(ts_ms, (int, float)) or ts_ms <= 0:
        return None
    try:
        return datetime.fromtimestamp(ts_ms / 1000.0, tz=timezone.utc).astimezone()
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


def compute_roasts(tagline, yolo_pct, top_provider, top_provider_pct, provider_count, subagents_total, cache_hit_pct, streak_days, db_gb, polite_pct, human_msgs, night_pct):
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
    if streak_days >= 45:
        roasts.append(f"{streak_days}-day streak. Your agents have better attendance than most offices.")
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
    return [r for r in roasts if not (r in seen or seen.add(r))]


def parse_usage_cache(cache_path: str | None, rates_doc, filter_year: int | None):
    if not cache_path:
        return None
    with open(cache_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    if not isinstance(data, dict) or "files" not in data:
        return None

    models = data.get("models") or []
    by_dk = {}
    no_dk = []
    for fv in data["files"].values():
        if not isinstance(fv, dict) or not fv.get("r"):
            continue
        prov_raw = fv.get("p") or ""
        for row in fv["r"]:
            if not isinstance(row, list) or len(row) < 8:
                continue
            dt = parse_local_ms(row[0])
            if filter_year and dt and dt.year != filter_year:
                continue
            dk = row[8] if len(row) > 8 else None
            tot = (row[3] or 0) + (row[4] or 0) + (row[5] or 0) + (row[6] or 0)
            if dk:
                prev = by_dk.get(dk)
                if prev is None or tot > prev[3]:
                    by_dk[dk] = (row, prov_raw, dt, tot)
            else:
                no_dk.append((row, prov_raw, dt, tot))

    fresh = cr = cc = out = reas = calls = 0
    usd = saved = 0.0
    covered = set()
    prov_toks = Counter()
    model_toks = Counter()
    model_calls = Counter()
    hour_buckets = [0] * 24
    dow_buckets = [0] * 7
    daily_calls: dict[str, int] = {}
    daily_toks: dict[str, int] = {}
    earliest = latest = None

    for row, prov_raw, dt, _ in list(by_dk.values()) + no_dk:
        mi = row[1]
        mname = models[mi] if isinstance(mi, int) and 0 <= mi < len(models) else ""
        fam = normalize_provider(prov_raw, mname)
        covered.add(fam)

        i_t, cr_t, cc_t, o_t, r_t = int(row[3] or 0), int(row[4] or 0), int(row[5] or 0), int(row[6] or 0), int(row[7] or 0)
        rtok = i_t + cr_t + cc_t + o_t
        fresh += i_t; cr += cr_t; cc += cc_t; out += o_t; reas += r_t; calls += 1
        prov_toks[fam] += rtok
        if mname:
            model_toks[mname] += rtok
            model_calls[mname] += 1

        direct_cost = row[9] if len(row) > 9 and isinstance(row[9], (int, float)) and row[9] > 0 else 0.0
        rt = lookup_rate(rates_doc, mname)
        if direct_cost > 0:
            usd += direct_cost
            if rt and (rt.get("input_cost_per_token") or 0) > (rt.get("cache_read_input_token_cost") or 0):
                saved += cr_t * ((rt.get("input_cost_per_token") or 0) - (rt.get("cache_read_input_token_cost") or 0))
            else:
                saved += (cr_t / 1e6) * 2.7
        elif rt:
            ic = float(rt.get("input_cost_per_token") or 0)
            oc = float(rt.get("output_cost_per_token") or 0)
            crc = float(rt.get("cache_read_input_token_cost") or 0)
            ccc = float(rt.get("cache_creation_input_token_cost") or ic)
            usd += i_t * ic + cr_t * crc + cc_t * ccc + o_t * oc
            if ic > crc:
                saved += cr_t * (ic - crc)
        else:
            usd += (i_t / 1e6) * 3.0 + (cc_t / 1e6) * 3.75 + (cr_t / 1e6) * 0.3 + (o_t / 1e6) * 15.0
            saved += (cr_t / 1e6) * 2.7

        if dt:
            hour_buckets[dt.hour] += 1
            dow_buckets[(dt.weekday() + 1) % 7] += 1
            dk = dt.strftime("%Y-%m-%d")
            daily_calls[dk] = daily_calls.get(dk, 0) + 1
            daily_toks[dk] = daily_toks.get(dk, 0) + rtok
            earliest = dt if earliest is None or dt < earliest else earliest
            latest = dt if latest is None or dt > latest else latest

    return {
        "version": data.get("version") or 0,
        "calls": calls,
        "fresh": fresh,
        "cr": cr,
        "cc": cc,
        "out": out,
        "reas": reas,
        "usd": usd,
        "saved": saved,
        "covered": covered,
        "prov_toks": prov_toks,
        "model_toks": model_toks,
        "model_calls": model_calls,
        "hour_buckets": hour_buckets,
        "dow_buckets": dow_buckets,
        "daily_calls": daily_calls,
        "daily_toks": daily_toks,
        "earliest": earliest,
        "latest": latest,
    }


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
    userdata_dir = os.path.dirname(db_path)
    db_size_bytes = os.path.getsize(db_path)

    rates_doc = load_model_rates(userdata_dir)
    uc = parse_usage_cache(find_latest_usage_cache(userdata_dir), rates_doc, filter_year)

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
    earliest_dt = uc["earliest"] if uc else None
    latest_dt = uc["latest"] if uc else None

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

    run_prov_counts = Counter()
    run_model_counts = Counter()
    status_counts = Counter()
    run_hours = [0] * 24
    run_dows = [0] * 7
    run_daily: dict[str, int] = {}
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
        run_prov_counts[fam] += 1
        if model:
            run_model_counts[model] += 1
        status_counts[status or "unknown"] += 1
        pid = thread_project.get(tid)
        if pid in projects:
            projects[pid]["runs"] += 1
        if dt:
            run_hours[dt.hour] += 1
            run_dows[(dt.weekday() + 1) % 7] += 1
            dk = dt.strftime("%Y-%m-%d")
            run_daily[dk] = run_daily.get(dk, 0) + 1
            earliest_dt = dt if earliest_dt is None or dt < earliest_dt else earliest_dt
            latest_dt = dt if latest_dt is None or dt > latest_dt else latest_dt
        if req_at and comp_at:
            d1, d2 = parse_local_dt(req_at), parse_local_dt(comp_at)
            if d1 and d2:
                dur = (d2 - d1).total_seconds()
                if 0 < dur < 12 * 3600:
                    total_dur_sec += dur
                    timed_runs += 1
                    longest_dur_sec = max(longest_dur_sec, dur)

    fresh_input = cached_tokens = cache_write_tokens = output_tokens = reasoning_tokens = provider_turns = total_api_calls = 0
    est_usd = est_saved_usd = 0.0
    arena_prov = Counter()
    arena_model = Counter()
    arena_model_calls = Counter()
    hour_buckets = list(uc["hour_buckets"]) if uc else list(run_hours)
    dow_buckets = list(uc["dow_buckets"]) if uc else list(run_dows)
    daily_activity = dict(uc["daily_calls"]) if uc else dict(run_daily)
    daily_toks = dict(uc["daily_toks"]) if uc else {}
    arena_metric = "tokens" if uc else "runs"

    if uc:
        fresh_input, cached_tokens, cache_write_tokens, output_tokens, reasoning_tokens = uc["fresh"], uc["cr"], uc["cc"], uc["out"], uc["reas"]
        est_usd, est_saved_usd, total_api_calls = uc["usd"], uc["saved"], uc["calls"]
        arena_prov.update(uc["prov_toks"])
        arena_model.update(uc["model_toks"])
        arena_model_calls.update(uc["model_calls"])
        if "orchestration_v2_projection_provider_turns" in tables and "orchestration_v2_projection_run_attempts" in tables:
            yc = f"WHERE substr(COALESCE(pt.started_at, pt.completed_at), 1, 4) = '{filter_year}'" if filter_year else ""
            for prov, model, ts, inp, outp, cached, cw, reas in cur.execute(
                f"""
                SELECT ra.provider, json_extract(r.payload_json, '$.modelSelection.model'),
                       COALESCE(pt.started_at, pt.completed_at),
                       COALESCE(json_extract(pt.payload_json, '$.turnTokenUsage.inputTokens'), json_extract(pt.payload_json, '$.tokenUsage.inputTokens'), 0),
                       COALESCE(json_extract(pt.payload_json, '$.turnTokenUsage.outputTokens'), json_extract(pt.payload_json, '$.tokenUsage.outputTokens'), 0),
                       COALESCE(json_extract(pt.payload_json, '$.turnTokenUsage.cachedInputTokens'), json_extract(pt.payload_json, '$.tokenUsage.cachedInputTokens'), 0),
                       COALESCE(json_extract(pt.payload_json, '$.turnTokenUsage.cacheCreationTokens'), 0),
                       COALESCE(json_extract(pt.payload_json, '$.turnTokenUsage.reasoningTokens'), json_extract(pt.payload_json, '$.tokenUsage.reasoningOutputTokens'), 0)
                FROM orchestration_v2_projection_provider_turns pt
                JOIN orchestration_v2_projection_run_attempts ra ON pt.run_attempt_id = ra.attempt_id
                LEFT JOIN orchestration_v2_projection_runs r ON ra.run_id = r.run_id
                {yc}
                """
            ):
                provider_turns += 1
                fam = normalize_provider(prov, model)
                if fam in uc["covered"]:
                    continue
                inp_t, out_t, c_t, cw_t, r_t = int(inp or 0), int(outp or 0), int(cached or 0), int(cw or 0), int(reas or 0)
                fr_t = max(0, inp_t - c_t - cw_t)
                tt = inp_t + out_t
                if tt <= 0:
                    continue
                fresh_input += fr_t; cached_tokens += c_t; cache_write_tokens += cw_t; output_tokens += out_t; reasoning_tokens += r_t
                total_api_calls += 1
                arena_prov[fam] += tt
                if model:
                    arena_model[model] += tt
                    arena_model_calls[model] += 1
                rt = lookup_rate(rates_doc, model)
                if rt:
                    ic = float(rt.get("input_cost_per_token") or 0)
                    oc = float(rt.get("output_cost_per_token") or 0)
                    crc = float(rt.get("cache_read_input_token_cost") or 0)
                    ccc = float(rt.get("cache_creation_input_token_cost") or ic)
                    est_usd += fr_t * ic + c_t * crc + cw_t * ccc + out_t * oc
                    if ic > crc:
                        est_saved_usd += c_t * (ic - crc)
                else:
                    est_usd += (fr_t / 1e6) * 2.0 + (c_t / 1e6) * 0.2 + (out_t / 1e6) * 12.0
                    est_saved_usd += (c_t / 1e6) * 1.8
                dt = parse_local_dt(ts)
                if dt:
                    hour_buckets[dt.hour] += 1
                    dow_buckets[(dt.weekday() + 1) % 7] += 1
                    dk = dt.strftime("%Y-%m-%d")
                    daily_activity[dk] = daily_activity.get(dk, 0) + 1
                    daily_toks[dk] = daily_toks.get(dk, 0) + tt
    elif "orchestration_v2_projection_provider_turns" in tables:
        yc = f"WHERE substr(COALESCE(started_at, completed_at), 1, 4) = '{filter_year}'" if filter_year else ""
        r = cur.execute(
            f"""
            SELECT COUNT(*),
              SUM(COALESCE(json_extract(payload_json, '$.turnTokenUsage.inputTokens'), json_extract(payload_json, '$.tokenUsage.inputTokens'), 0)),
              SUM(COALESCE(json_extract(payload_json, '$.turnTokenUsage.outputTokens'), json_extract(payload_json, '$.tokenUsage.outputTokens'), 0)),
              SUM(COALESCE(json_extract(payload_json, '$.turnTokenUsage.cachedInputTokens'), json_extract(payload_json, '$.tokenUsage.cachedInputTokens'), 0)),
              SUM(COALESCE(json_extract(payload_json, '$.turnTokenUsage.cacheCreationTokens'), 0)),
              SUM(COALESCE(json_extract(payload_json, '$.turnTokenUsage.reasoningTokens'), json_extract(payload_json, '$.tokenUsage.reasoningOutputTokens'), 0))
            FROM orchestration_v2_projection_provider_turns {yc}
            """
        ).fetchone()
        if r:
            provider_turns, inp_t, output_tokens, cached_tokens, cache_write_tokens, reasoning_tokens = [int(x or 0) for x in r]
            fresh_input = max(0, inp_t - cached_tokens - cache_write_tokens)
            est_usd = (fresh_input / 1e6) * 3.0 + (cache_write_tokens / 1e6) * 3.75 + (cached_tokens / 1e6) * 0.3 + (output_tokens / 1e6) * 15.0
            est_saved_usd = (cached_tokens / 1e6) * 2.7
        arena_prov.update(run_prov_counts)
        arena_model.update(run_model_counts)
        arena_model_calls.update(run_model_counts)

    input_tokens = fresh_input + cached_tokens + cache_write_tokens
    total_tokens = input_tokens + output_tokens
    cache_hit_pct = min(100.0, (cached_tokens / input_tokens) * 100.0) if input_tokens else 0.0

    sub_native = sub_delegated = 0
    if "orchestration_v2_projection_subagents" in tables:
        yc = f"WHERE substr(COALESCE(started_at, updated_at), 1, 4) = '{filter_year}'" if filter_year else ""
        for origin, cnt in cur.execute(f"SELECT origin, COUNT(*) FROM orchestration_v2_projection_subagents {yc} GROUP BY origin"):
            if origin == "app_owned":
                sub_delegated += int(cnt or 0)
            else:
                sub_native += int(cnt or 0)
    sub_total = sub_native + sub_delegated

    checkpoints = int(cur.execute(f"SELECT COUNT(*) FROM orchestration_v2_projection_checkpoints {'WHERE substr(captured_at, 1, 4) = ' + repr(str(filter_year)) if filter_year else ''}").fetchone()[0] or 0) if "orchestration_v2_projection_checkpoints" in tables else 0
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

    max_items = int(cur.execute("SELECT MAX(item_count) FROM orchestration_v2_projection_thread_item_counts").fetchone()[0] or 0) if "orchestration_v2_projection_thread_item_counts" in tables else 0
    sched_active = sched_runs = 0
    if "scheduled_tasks" in tables:
        sr = cur.execute("SELECT SUM(CASE WHEN enabled = 1 THEN 1 ELSE 0 END), SUM(COALESCE(run_count, 0)) FROM scheduled_tasks").fetchone()
        sched_active, sched_runs = int(sr[0] or 0), int(sr[1] or 0)

    human_msgs = agent_prompt_msgs = asst_msgs = polite = urgent = cont = total_chars = 0
    sample_n = 1
    word_counts = Counter()
    if "orchestration_v2_projection_messages" in tables:
        for role, cb, cnt in cur.execute("SELECT role, json_extract(payload_json, '$.createdBy'), COUNT(*) FROM orchestration_v2_projection_messages GROUP BY role, 2"):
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
            SELECT length(json_extract(payload_json, '$.text')), lower(substr(json_extract(payload_json, '$.text'), 1, 500))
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
            h300 = h[:300]
            if re.search(r"\b(please|pls|thanks|thank you|appreciate|ty)\b", h300):
                polite += 1
            if re.search(r"\b(fix|broken|bug|error|undo|revert|wrong|nope|stop|fail)\b", h300):
                urgent += 1
            if re.match(r"^(continue|go on|keep going|proceed|yes|yep|yeah|ok|okay|lgtm|do it|go ahead)\b", h300.strip()):
                cont += 1
            for w in set(re.findall(r"\b[a-z]{3,16}\b", h)):
                if w in SAFE_SIGNATURE_VOCAB:
                    word_counts[w] += 1
    top_words = [{"word": w, "count": c} for w, c in word_counts.most_common(10)]
    user_msgs = human_msgs or agent_prompt_msgs
    con.close()

    tot_p_w = sum(arena_prov.values()) or 1
    providers = [
        {"name": n, "runs": run_prov_counts.get(n, 0), "tokens": w if arena_metric == "tokens" else 0, "sharePct": round((w / tot_p_w) * 100, 1)}
        for n, w in arena_prov.most_common()
    ]
    tot_m_w = sum(arena_model.values()) or 1
    top_models = [
        {"model": m, "provider": normalize_provider("", m), "runs": arena_model_calls.get(m, run_model_counts.get(m, 0)), "tokens": w if arena_metric == "tokens" else 0, "sharePct": round((w / tot_m_w) * 100, 1)}
        for m, w in arena_model.most_common(8)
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

    active_days, longest_streak, busiest_day, busiest_runs = compute_streaks(daily_activity)
    busiest_toks = daily_toks.get(busiest_day, 0) if busiest_day else 0
    monthly = build_monthly_series(daily_activity, daily_toks)
    peak_month = max(monthly, key=lambda x: x["tokens"] or x["calls"]) if monthly else {"month": "", "label": "n/a", "tokens": 0, "calls": 0}
    end_date = latest_dt.date() if latest_dt else datetime.now().date()
    heatmap = []
    for i in range(83, -1, -1):
        d = end_date - timedelta(days=i)
        dk = d.strftime("%Y-%m-%d")
        heatmap.append({"date": dk, "count": daily_activity.get(dk, 0), "tokens": daily_toks.get(dk, 0)})

    peak_hour = max(range(24), key=lambda h: hour_buckets[h])
    tot_h = sum(hour_buckets) or 1
    night_pct = round((sum(hour_buckets[h] for h in (22, 23, 0, 1, 2, 3, 4)) / tot_h) * 100, 1)
    rt_total = full_access + approval
    yolo_pct = round((full_access / rt_total) * 100, 1) if rt_total else 0.0
    completed = status_counts.get("completed", 0)
    completion_pct = round((completed / total_runs) * 100, 1) if total_runs else 0.0
    active_year = filter_year or (latest_dt.year if latest_dt else datetime.now().year)

    archetype = compute_archetype(
        sub_total, user_msgs, len(providers), providers[0]["sharePct"] if providers else 100, yolo_pct, night_pct, max_items, plans, handoffs
    )
    roasts = compute_roasts(
        archetype["tagline"], yolo_pct, providers[0]["name"] if providers else "Claude",
        providers[0]["sharePct"] if providers else 100, len(providers), sub_total, round(cache_hit_pct, 1),
        longest_streak, round(db_size_bytes / 1e9, 2), round((polite / sample_n) * 100, 1), human_msgs, night_pct
    )

    stats = {
        "schemaVersion": 2,
        "telemetrySource": f"usage-scan-cache-v{uc['version']}+statev2" if uc else "statev2",
        "generatedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "period": {
            "label": str(active_year),
            "allTime": filter_year is None,
            "earliestDate": earliest_dt.strftime("%Y-%m-%d") if earliest_dt else None,
            "latestDate": latest_dt.strftime("%Y-%m-%d") if latest_dt else None,
        },
        "profile": {"handle": args.handle, "dbSizeGb": round(db_size_bytes / 1e9, 2)},
        "headline": {
            "totalTokens": total_tokens,
            "inputTokens": input_tokens,
            "freshInputTokens": fresh_input,
            "cachedInputTokens": cached_tokens,
            "cacheCreationTokens": cache_write_tokens,
            "outputTokens": output_tokens,
            "reasoningTokens": reasoning_tokens,
            "cacheHitRatePct": round(cache_hit_pct, 1),
            "estimatedApiUsd": round(est_usd),
            "estimatedCacheSavedUsd": round(est_saved_usd),
            "totalApiCalls": total_api_calls or provider_turns,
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
            "metric": arena_metric,
            "totalModelsCount": len(arena_model),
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
            "busiestDayTokens": busiest_toks,
            "monthly": monthly,
            "peakMonth": peak_month,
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
            "topWords": top_words,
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
