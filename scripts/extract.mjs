#!/usr/bin/env node
/**
 * T3 Code Wrapped — Local Read-Only SQLite Extractor (Zero Dependencies)
 *
 * Uses Node's built-in `node:sqlite` (Node >= 22.5) to read `~/.t3/userdata/statev2.sqlite`
 * (or legacy `state.sqlite`) strictly in read-only mode. Zero network calls. Zero writes.
 * Raw prompts and file paths are never exported.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function parseArgs(argv) {
  const opts = {
    baseDir: process.env.T3_BASE_DIR || path.join(os.homedir(), '.t3'),
    dbPath: null,
    year: null, // e.g. 2026 or 'all'
    out: null,
    handle: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--base-dir' && argv[i + 1]) opts.baseDir = argv[++i];
    else if (a === '--db' && argv[i + 1]) opts.dbPath = argv[++i];
    else if (a === '--year' && argv[i + 1]) opts.year = argv[++i];
    else if (a === '--all-time') opts.year = 'all';
    else if (a === '--out' && argv[i + 1]) opts.out = argv[++i];
    else if (a === '--handle' && argv[i + 1]) opts.handle = argv[++i];
  }
  return opts;
}

export function resolveDbPath(opts) {
  if (opts.dbPath) {
    if (!fs.existsSync(opts.dbPath)) {
      throw new Error(`SQLite database not found at: ${opts.dbPath}`);
    }
    return opts.dbPath;
  }
  const candidates = [
    path.join(opts.baseDir, 'userdata', 'statev2.sqlite'),
    path.join(opts.baseDir, 'statev2.sqlite'),
    path.join(opts.baseDir, 'userdata', 'state.sqlite'),
    path.join(opts.baseDir, 'state.sqlite'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error(
    `Could not locate T3 Code SQLite database under ${opts.baseDir}. Pass --db <path> or --demo.`
  );
}

export function normalizeProviderFamily(providerRaw, modelRaw) {
  const m = (modelRaw || '').toLowerCase();
  const p = (providerRaw || '').toLowerCase();
  if (m.includes('claude') || p.includes('claude') || p.includes('anthropic')) return 'Claude';
  if (
    m.includes('gpt') ||
    m.includes('codex') ||
    /^o[134](-|$)/.test(m) ||
    p.includes('codex') ||
    p.includes('openai')
  ) {
    return 'Codex';
  }
  if (m.includes('gemini') || p.includes('antigravity') || p.includes('gemini') || p.includes('google')) {
    return 'Gemini';
  }
  if (m.includes('grok') || p.includes('grok') || p.includes('xai')) return 'Grok';
  if (m.includes('deepseek') || p.includes('deepseek')) return 'DeepSeek';
  if (m.includes('qwen') || p.includes('qwen')) return 'Qwen';
  if (p.includes('cursor')) return 'Cursor';
  if (p.includes('opencode')) return 'OpenCode';
  if (!providerRaw && !modelRaw) return 'Other';
  const clean = (providerRaw || modelRaw).split(/[-_/:]/)[0];
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : 'Other';
}

export function computeStreaks(dayCountMap) {
  const days = [...dayCountMap.keys()].sort();
  if (days.length === 0) {
    return { activeDays: 0, longestStreak: 0, currentStreak: 0, busiestDay: null, busiestDayCount: 0 };
  }
  let longest = 1;
  let run = 1;
  for (let i = 1; i < days.length; i++) {
    const prev = Date.parse(days[i - 1] + 'T00:00:00Z');
    const curr = Date.parse(days[i] + 'T00:00:00Z');
    const diffDays = Math.round((curr - prev) / 86400000);
    if (diffDays === 1) {
      run += 1;
      if (run > longest) longest = run;
    } else if (diffDays > 1) {
      run = 1;
    }
  }
  let busiestDay = days[0];
  let busiestDayCount = dayCountMap.get(days[0]) || 0;
  for (const [d, c] of dayCountMap.entries()) {
    if (c > busiestDayCount) {
      busiestDay = d;
      busiestDayCount = c;
    }
  }
  return {
    activeDays: days.length,
    longestStreak: longest,
    currentStreak: run,
    busiestDay,
    busiestDayCount,
  };
}

export function computeArchetype(metrics) {
  const {
    subagentsTotal,
    userMessages,
    providerCount,
    topProviderSharePct,
    yoloPct,
    nightSharePct,
    maxThreadItems,
    plansCount,
    crossProviderHandoffs,
  } = metrics;

  const subagentRatio = userMessages > 0 ? subagentsTotal / userMessages : 0;

  if (subagentsTotal >= 300 || subagentRatio >= 0.2) {
    return {
      id: 'fleet-admiral',
      title: 'The Fleet Admiral',
      serifAccent: 'Admiral',
      prefix: 'The Fleet',
      rarity: 'TOP 1% ORCHESTRATOR',
      tagline: 'More parallel subagents than most engineering orgs.',
      traits: [
        `${subagentsTotal.toLocaleString()} subagents dispatched across your fleet`,
        `${providerCount} model providers orchestrated under one roof`,
        `${yoloPct.toFixed(1)}% full-access autonomy — zero hand-holding`,
      ],
    };
  }
  if (providerCount >= 3 && topProviderSharePct < 68) {
    return {
      id: 'model-polyglot',
      title: 'The Model Polyglot',
      serifAccent: 'Polyglot',
      prefix: 'The Model',
      rarity: 'MULTI-MODEL NATIVE',
      tagline: 'Zero loyalty to one lab. Only loyalty to shipping.',
      traits: [
        `${providerCount} distinct AI providers blended into one workflow`,
        `${crossProviderHandoffs} cross-provider context handoffs`,
        `Top provider stayed at ${topProviderSharePct.toFixed(0)}% — true multi-model discipline`,
      ],
    };
  }
  if (nightSharePct >= 28) {
    return {
      id: 'midnight-architect',
      title: 'The 3 AM Architect',
      serifAccent: 'Architect',
      prefix: 'The 3 AM',
      rarity: 'CERTIFIED NIGHT SHIFT',
      tagline: 'While production sleeps, your worktrees compile.',
      traits: [
        `${nightSharePct.toFixed(0)}% of your activity fired between 10 PM and 5 AM`,
        `${plansCount.toLocaleString()} structured plans drafted in the quiet hours`,
        `Peak velocity hits long after standup ends`,
      ],
    };
  }
  if (yoloPct >= 92) {
    return {
      id: 'yolo-commander',
      title: 'The Full-Access Cowboy',
      serifAccent: 'Cowboy',
      prefix: 'The Full-Access',
      rarity: 'NO GUARDRAILS',
      tagline: 'Approval dialogs are just latency with extra steps.',
      traits: [
        `${yoloPct.toFixed(1)}% of threads launched in full-access mode`,
        `Git checkpoints serve as the only safety net needed`,
        `High-trust autonomous execution across every repo`,
      ],
    };
  }
  if (maxThreadItems >= 1500) {
    return {
      id: 'deep-diver',
      title: 'The Context Leviathan',
      serifAccent: 'Leviathan',
      prefix: 'The Context',
      rarity: 'DEEP SESSION LEGEND',
      tagline: 'Why start a new thread when the current one has lore?',
      traits: [
        `Longest marathon thread hit ${maxThreadItems.toLocaleString()} items`,
        `Prompt caching works overtime keeping your sessions warm`,
        `Deep stateful iteration over throwaway one-shots`,
      ],
    };
  }
  return {
    id: 'precision-operator',
    title: 'The Precision Operator',
    serifAccent: 'Operator',
    prefix: 'The Precision',
    rarity: 'CLEAN EXECUTION',
    tagline: 'Tight loops, clean worktrees, surgical merges.',
    traits: [
      `Balanced prompting rhythm with high run completion`,
      `Clean multi-project execution inside T3 Code`,
      `High signal-to-noise ratio on every agent turn`,
    ],
  };
}

export function computeRoasts(m) {
  const roasts = [];
  if (m.archetypeTagline) roasts.push(m.archetypeTagline);

  if (m.yoloPct >= 95) {
    roasts.push(`${m.yoloPct}% full-access. You treat approval dialogs like terms of service.`);
  } else if (m.yoloPct >= 80) {
    roasts.push(`${m.yoloPct}% full-access — trusting git checkpoints more than your own eyes.`);
  }

  if (m.topProviderSharePct >= 75 && m.providerCount >= 2) {
    roasts.push(`${m.topProviderSharePct}% ${m.topProvider} loyalist — the other ${m.providerCount - 1} providers are just backup dancers.`);
  } else if (m.providerCount >= 3 && m.topProviderSharePct < 68) {
    roasts.push(`${m.providerCount} providers under one roof. Zero lab loyalty, maximum shipping speed.`);
  }

  if (m.subagentsTotal >= 1000) {
    roasts.push(`${m.subagentsTotal.toLocaleString('en-US')} subagents spawned. Basically a Fortune 500 middle manager now.`);
  } else if (m.subagentsTotal >= 100) {
    roasts.push(`${m.subagentsTotal.toLocaleString('en-US')} subagents dispatched — delegating like a staff engineer.`);
  }

  if (m.cacheHitRatePct >= 92) {
    roasts.push(`${m.cacheHitRatePct}% prompt cache hit rate. The KV cache owes you a holiday card.`);
  }

  if (m.dbSizeGb >= 10) {
    roasts.push(`${m.dbSizeGb.toFixed(1)} GB local SQLite brain. Larger than GTA: San Andreas.`);
  } else if (m.dbSizeGb >= 2) {
    roasts.push(`${m.dbSizeGb.toFixed(1)} GB of local agent lore sitting quietly in ~/.t3.`);
  }

  if (m.politePct <= 3 && m.humanMessages >= 50) {
    roasts.push(`Said "please" in ${m.politePct}% of prompts. All business, zero small talk.`);
  } else if (m.politePct >= 18) {
    roasts.push(`Said "please" in ${m.politePct}% of prompts — you'll be spared in the uprising.`);
  }

  if (m.nightSharePct >= 24) {
    roasts.push(`${m.nightSharePct}% of runs fired after 10 PM. Sleep is apparently optional.`);
  }

  return [...new Set(roasts)];
}

function toLocalParts(isoString) {
  if (!isoString) return null;
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return {
    year: y,
    dateKey: `${y}-${m}-${day}`,
    hour: d.getHours(),
    dow: d.getDay(), // 0 = Sun
    ms: d.getTime(),
  };
}

export async function extractStats(opts) {
  const { DatabaseSync } = await import('node:sqlite');
  const dbPath = resolveDbPath(opts);
  const dbSizeBytes = fs.statSync(dbPath).size;
  const db = new DatabaseSync(dbPath, { readOnly: true });

  try {
    const tables = new Set(
      db
        .prepare("SELECT name FROM sqlite_master WHERE type='table'")
        .all()
        .map((r) => r.name)
    );

    const isV2 = tables.has('orchestration_v2_projection_threads');
    if (!isV2) {
      throw new Error(
        'Legacy V1 state.sqlite detected without V2 projections. Please update T3 Code or run scripts/extract.py.'
      );
    }

    const filterYear = opts.year && opts.year !== 'all' ? Number(opts.year) : null;

    // 1. Projects
    const projectMap = new Map();
    if (tables.has('projection_projects')) {
      const projRows = db
        .prepare(
          `SELECT project_id, title, created_at FROM projection_projects WHERE deleted_at IS NULL`
        )
        .all();
      for (const p of projRows) {
        projectMap.set(p.project_id, { id: p.project_id, name: p.title || 'Untitled Project', threads: 0, runs: 0 });
      }
    }

    // 2. Threads
    const threadRows = db
      .prepare(
        `SELECT
           thread_id, project_id, default_provider, runtime_mode, interaction_mode,
           created_at, updated_at, archived_at,
           json_extract(payload_json, '$.modelSelection.model') AS model,
           json_extract(payload_json, '$.worktreePath') AS worktree_path,
           json_extract(payload_json, '$.linkedPullRequest') AS linked_pr,
           json_extract(payload_json, '$.settledAt') AS settled_at,
           json_extract(payload_json, '$.createdBy') AS created_by
         FROM orchestration_v2_projection_threads
         WHERE deleted_at IS NULL`
      )
      .all();

    let totalThreads = 0;
    let worktreeThreads = 0;
    let settledThreads = 0;
    let linkedPrThreads = 0;
    let fullAccessThreads = 0;
    let approvalThreads = 0;
    let planModeThreads = 0;
    let agentCreatedThreads = 0;
    let userCreatedThreads = 0;
    let earliestMs = Infinity;
    let latestMs = 0;
    const threadProjectLookup = new Map();
    const validThreadIds = new Set();

    for (const t of threadRows) {
      const p = toLocalParts(t.created_at || t.updated_at);
      if (filterYear && p && p.year !== filterYear) continue;
      totalThreads += 1;
      validThreadIds.add(t.thread_id);
      threadProjectLookup.set(t.thread_id, t.project_id);
      if (p) {
        if (p.ms < earliestMs) earliestMs = p.ms;
        if (p.ms > latestMs) latestMs = p.ms;
      }
      if (t.worktree_path) worktreeThreads += 1;
      if (t.settled_at) settledThreads += 1;
      if (t.linked_pr) linkedPrThreads += 1;
      if (t.runtime_mode === 'full-access' || t.runtime_mode === 'auto') fullAccessThreads += 1;
      else if (t.runtime_mode === 'approval-required') approvalThreads += 1;
      if (t.interaction_mode === 'plan') planModeThreads += 1;
      if (t.created_by === 'agent') agentCreatedThreads += 1;
      else if (t.created_by === 'user') userCreatedThreads += 1;

      if (t.project_id && projectMap.has(t.project_id)) {
        projectMap.get(t.project_id).threads += 1;
      }
    }

    // 3. Runs (provider + model breakdown + status + circadian rhythm + duration)
    const runRows = db
      .prepare(
        `SELECT
           thread_id, provider, status, requested_at, completed_at,
           json_extract(payload_json, '$.modelSelection.model') AS model
         FROM orchestration_v2_projection_runs`
      )
      .all();

    const providerCounts = new Map();
    const modelCounts = new Map();
    const statusCounts = new Map();
    const hourBuckets = new Array(24).fill(0);
    const dowBuckets = new Array(7).fill(0);
    const dailyCounts = new Map();
    let totalRuns = 0;
    let totalRunDurationMs = 0;
    let longestRunMs = 0;
    let timedRuns = 0;

    for (const r of runRows) {
      const lp = toLocalParts(r.requested_at || r.completed_at);
      if (filterYear && lp && lp.year !== filterYear) continue;
      totalRuns += 1;

      const family = normalizeProviderFamily(r.provider, r.model);
      providerCounts.set(family, (providerCounts.get(family) || 0) + 1);
      if (r.model) {
        modelCounts.set(r.model, (modelCounts.get(r.model) || 0) + 1);
      }
      const st = r.status || 'unknown';
      statusCounts.set(st, (statusCounts.get(st) || 0) + 1);

      const projId = threadProjectLookup.get(r.thread_id);
      if (projId && projectMap.has(projId)) {
        projectMap.get(projId).runs += 1;
      }

      if (lp) {
        hourBuckets[lp.hour] += 1;
        dowBuckets[lp.dow] += 1;
        dailyCounts.set(lp.dateKey, (dailyCounts.get(lp.dateKey) || 0) + 1);
        if (lp.ms < earliestMs) earliestMs = lp.ms;
        if (lp.ms > latestMs) latestMs = lp.ms;
      }
      if (r.requested_at && r.completed_at) {
        const dur = Date.parse(r.completed_at) - Date.parse(r.requested_at);
        if (dur > 0 && dur < 1000 * 60 * 60 * 12) {
          totalRunDurationMs += dur;
          timedRuns += 1;
          if (dur > longestRunMs) longestRunMs = dur;
        }
      }
    }

    // 4. Token usage from provider_turns (honest non-double-counted accounting)
    let inputTokens = 0;
    let outputTokens = 0;
    let cachedInputTokens = 0;
    let cacheCreationTokens = 0;
    let reasoningTokens = 0;
    let providerTurns = 0;

    if (tables.has('orchestration_v2_projection_provider_turns')) {
      const yearClause = filterYear ? `WHERE substr(COALESCE(started_at, completed_at), 1, 4) = '${filterYear}'` : '';
      const tokRow = db
        .prepare(
          `SELECT
             COUNT(*) AS turns,
             SUM(COALESCE(json_extract(payload_json, '$.turnTokenUsage.inputTokens'), json_extract(payload_json, '$.tokenUsage.inputTokens'), 0)) AS inp,
             SUM(COALESCE(json_extract(payload_json, '$.turnTokenUsage.outputTokens'), json_extract(payload_json, '$.tokenUsage.outputTokens'), 0)) AS outp,
             SUM(COALESCE(json_extract(payload_json, '$.turnTokenUsage.cachedInputTokens'), json_extract(payload_json, '$.tokenUsage.cachedInputTokens'), 0)) AS cached,
             SUM(COALESCE(json_extract(payload_json, '$.turnTokenUsage.cacheCreationTokens'), 0)) AS cache_write,
             SUM(COALESCE(json_extract(payload_json, '$.turnTokenUsage.reasoningTokens'), json_extract(payload_json, '$.tokenUsage.reasoningOutputTokens'), 0)) AS reasoning
           FROM orchestration_v2_projection_provider_turns
           ${yearClause}`
        )
        .get();
      if (tokRow) {
        providerTurns = Number(tokRow.turns || 0);
        inputTokens = Number(tokRow.inp || 0);
        outputTokens = Number(tokRow.outp || 0);
        cachedInputTokens = Number(tokRow.cached || 0);
        cacheCreationTokens = Number(tokRow.cache_write || 0);
        reasoningTokens = Number(tokRow.reasoning || 0);
      }
    }

    const totalTokens = inputTokens + outputTokens;
    const freshInputTokens = Math.max(0, inputTokens - cachedInputTokens - cacheCreationTokens);
    const cacheHitRatePct = inputTokens > 0 ? Math.min(100, (cachedInputTokens / inputTokens) * 100) : 0;

    // Conservative rough blended API equivalent estimate (clearly labeled in UI)
    // Fresh input ~$3/M, Cache write ~$3.75/M, Cached read ~$0.30/M, Output ~$15/M
    const estimatedApiUsd = Math.round(
      (freshInputTokens / 1e6) * 3.0 +
        (cacheCreationTokens / 1e6) * 3.75 +
        (cachedInputTokens / 1e6) * 0.3 +
        (outputTokens / 1e6) * 15.0
    );
    const estimatedCacheSavedUsd = Math.round((cachedInputTokens / 1e6) * (3.0 - 0.3));

    // 5. Subagents, Checkpoints, Plans, Context Transfers, Marathon Thread
    let subagentsNative = 0;
    let subagentsDelegated = 0;
    if (tables.has('orchestration_v2_projection_subagents')) {
      const yearClause = filterYear ? `WHERE substr(COALESCE(started_at, updated_at), 1, 4) = '${filterYear}'` : '';
      const subRows = db
        .prepare(`SELECT origin, COUNT(*) AS c FROM orchestration_v2_projection_subagents ${yearClause} GROUP BY origin`)
        .all();
      for (const s of subRows) {
        if (s.origin === 'app_owned') subagentsDelegated += Number(s.c || 0);
        else subagentsNative += Number(s.c || 0);
      }
    }
    const subagentsTotal = subagentsNative + subagentsDelegated;

    let checkpointsCount = 0;
    if (tables.has('orchestration_v2_projection_checkpoints')) {
      const yearClause = filterYear ? `WHERE substr(captured_at, 1, 4) = '${filterYear}'` : '';
      checkpointsCount = Number(
        db.prepare(`SELECT COUNT(*) AS c FROM orchestration_v2_projection_checkpoints ${yearClause}`).get()?.c || 0
      );
    }

    let plansCount = 0;
    if (tables.has('orchestration_v2_projection_plans')) {
      plansCount = Number(
        db.prepare(`SELECT COUNT(*) AS c FROM orchestration_v2_projection_plans`).get()?.c || 0
      );
    }

    let crossProviderHandoffs = 0;
    let threadForks = 0;
    let contextTransfersTotal = 0;
    if (tables.has('orchestration_v2_projection_context_transfers')) {
      const tfRows = db
        .prepare(`SELECT type, COUNT(*) AS c FROM orchestration_v2_projection_context_transfers GROUP BY type`)
        .all();
      for (const r of tfRows) {
        const c = Number(r.c || 0);
        contextTransfersTotal += c;
        if (r.type === 'provider_handoff') crossProviderHandoffs += c;
        if (r.type === 'fork') threadForks += c;
      }
    }

    let maxThreadItems = 0;
    if (tables.has('orchestration_v2_projection_thread_item_counts')) {
      maxThreadItems = Number(
        db.prepare(`SELECT MAX(item_count) AS m FROM orchestration_v2_projection_thread_item_counts`).get()?.m || 0
      );
    }

    let scheduledTasksActive = 0;
    let scheduledTaskRuns = 0;
    if (tables.has('scheduled_tasks')) {
      const st = db
        .prepare(`SELECT SUM(CASE WHEN enabled = 1 THEN 1 ELSE 0 END) AS en, SUM(COALESCE(run_count, 0)) AS rc FROM scheduled_tasks`)
        .get();
      scheduledTasksActive = Number(st?.en || 0);
      scheduledTaskRuns = Number(st?.rc || 0);
    }

    // 6. Lightweight Message & Prompt DNA scan (strictly aggregate counts — zero prompt text saved!)
    let humanMessages = 0;
    let agentPromptMessages = 0;
    let assistantMessages = 0;
    let politeHits = 0;
    let urgentHits = 0;
    let continueHits = 0;
    let totalUserChars = 0;
    let sampledUserCount = 1;

    if (tables.has('orchestration_v2_projection_messages')) {
      const roleRows = db
        .prepare(
          `SELECT role, json_extract(payload_json, '$.createdBy') AS cb, COUNT(*) AS c
           FROM orchestration_v2_projection_messages
           GROUP BY role, cb`
        )
        .all();
      for (const r of roleRows) {
        const c = Number(r.c || 0);
        if (r.role === 'assistant') assistantMessages += c;
        else if (r.role === 'user') {
          if (r.cb === 'agent') agentPromptMessages += c;
          else humanMessages += c;
        }
      }

      // Sample up to 5,000 recent human-authored messages for prompt DNA (no text stored)
      const userSample = db
        .prepare(
          `SELECT
             length(json_extract(payload_json, '$.text')) AS len,
             lower(substr(json_extract(payload_json, '$.text'), 1, 300)) AS head
           FROM orchestration_v2_projection_messages
           WHERE role = 'user'
             AND COALESCE(json_extract(payload_json, '$.createdBy'), 'user') = 'user'
             AND json_extract(payload_json, '$.text') IS NOT NULL
             AND length(json_extract(payload_json, '$.text')) > 0
           ORDER BY created_at DESC
           LIMIT 5000`
        )
        .all();

      for (const m of userSample) {
        totalUserChars += Number(m.len || 0);
        const h = m.head || '';
        if (/\b(please|pls|thanks|thank you|appreciate|ty)\b/.test(h)) politeHits += 1;
        if (/\b(fix|broken|bug|error|undo|revert|wrong|nope|stop|fail)\b/.test(h)) urgentHits += 1;
        if (/^(continue|go on|keep going|proceed|yes|yep|yeah|ok|okay|lgtm|do it|go ahead)\b/.test(h.trim())) {
          continueHits += 1;
        }
      }
      sampledUserCount = userSample.length || 1;
    }
    const userMessages = humanMessages || agentPromptMessages;

    // 7. Sort providers, models, projects, and compute derived rates
    const providers = [...providerCounts.entries()]
      .map(([name, runs]) => ({
        name,
        runs,
        sharePct: totalRuns > 0 ? Number(((runs / totalRuns) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.runs - a.runs);

    const topModels = [...modelCounts.entries()]
      .map(([model, runs]) => ({
        model,
        provider: normalizeProviderFamily('', model),
        runs,
        sharePct: totalRuns > 0 ? Number(((runs / totalRuns) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.runs - a.runs)
      .slice(0, 8);

    const topProjects = [...projectMap.values()]
      .filter((p) => p.runs > 0 || p.threads > 0)
      .sort((a, b) => b.runs - a.runs || b.threads - a.threads)
      .slice(0, 6)
      .map((p, idx) => ({
        name: p.name,
        redactedName: `Project ${String.fromCharCode(65 + idx)}`,
        runs: p.runs,
        threads: p.threads,
        sharePct: totalRuns > 0 ? Number(((p.runs / totalRuns) * 100).toFixed(1)) : 0,
      }));

    // Build last 84 days (12 weeks) heatmap array
    const heatmap = [];
    const anchorEnd = latestMs > 0 ? new Date(latestMs) : new Date();
    anchorEnd.setHours(0, 0, 0, 0);
    for (let i = 83; i >= 0; i--) {
      const d = new Date(anchorEnd.getTime() - i * 86400000);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      heatmap.push({ date: key, count: dailyCounts.get(key) || 0 });
    }

    const streaks = computeStreaks(dailyCounts);

    // Peak hour & night share
    let peakHour = 0;
    for (let h = 1; h < 24; h++) {
      if (hourBuckets[h] > hourBuckets[peakHour]) peakHour = h;
    }
    const nightHours = [22, 23, 0, 1, 2, 3, 4];
    const nightRuns = nightHours.reduce((s, h) => s + hourBuckets[h], 0);
    const nightSharePct = totalRuns > 0 ? Number(((nightRuns / totalRuns) * 100).toFixed(1)) : 0;

    const totalRuntimeTagged = fullAccessThreads + approvalThreads;
    const yoloPct =
      totalRuntimeTagged > 0 ? Number(((fullAccessThreads / totalRuntimeTagged) * 100).toFixed(1)) : 0;

    const completedRuns = statusCounts.get('completed') || 0;
    const completionRatePct =
      totalRuns > 0 ? Number(((completedRuns / totalRuns) * 100).toFixed(1)) : 0;

    const activeYear =
      filterYear ||
      (latestMs > 0 ? new Date(latestMs).getFullYear() : new Date().getFullYear());

    const archetype = computeArchetype({
      subagentsTotal,
      userMessages,
      providerCount: providers.length,
      topProviderSharePct: providers[0]?.sharePct || 100,
      yoloPct,
      nightSharePct,
      maxThreadItems,
      plansCount,
      crossProviderHandoffs,
    });

    const roasts = computeRoasts({
      archetypeTagline: archetype.tagline,
      yoloPct,
      topProvider: providers[0]?.name || 'Claude',
      topProviderSharePct: providers[0]?.sharePct || 100,
      providerCount: providers.length,
      subagentsTotal,
      cacheHitRatePct: Number(cacheHitRatePct.toFixed(1)),
      dbSizeGb: Number((dbSizeBytes / 1e9).toFixed(2)),
      politePct: Number(((politeHits / sampledUserCount) * 100).toFixed(1)),
      humanMessages,
      nightSharePct,
    });

    const stats = {
      schemaVersion: 1,
      generatedAt: new Date().toISOString(),
      period: {
        label: filterYear ? String(filterYear) : String(activeYear),
        allTime: !filterYear,
        earliestDate: Number.isFinite(earliestMs) ? new Date(earliestMs).toISOString().slice(0, 10) : null,
        latestDate: latestMs > 0 ? new Date(latestMs).toISOString().slice(0, 10) : null,
      },
      profile: {
        handle: opts.handle || '',
        dbSizeGb: Number((dbSizeBytes / 1e9).toFixed(2)),
      },
      headline: {
        totalTokens,
        inputTokens,
        freshInputTokens,
        cachedInputTokens,
        cacheCreationTokens,
        outputTokens,
        reasoningTokens,
        cacheHitRatePct: Number(cacheHitRatePct.toFixed(1)),
        estimatedApiUsd,
        estimatedCacheSavedUsd,
        totalRuns,
        completedRuns,
        completionRatePct,
        providerTurns,
        totalThreads,
        activeProjects: projectMap.size,
      },
      fleet: {
        subagentsTotal,
        subagentsNative,
        subagentsDelegated,
        worktreeThreads,
        checkpointsCount,
        plansCount,
        settledThreads,
        linkedPrThreads,
        crossProviderHandoffs,
        threadForks,
        contextTransfersTotal,
        scheduledTasksActive,
        scheduledTaskRuns,
        agentCreatedThreads,
        userCreatedThreads,
        leverageRatio: humanMessages > 0 ? Number(((totalRuns + subagentsTotal) / humanMessages).toFixed(1)) : 0,
        tokensPerPrompt: humanMessages > 0 ? Math.round(totalTokens / humanMessages) : 0,
      },
      arena: {
        providers,
        topModels,
        topModel: topModels[0]?.model || 'unknown',
        topProvider: providers[0]?.name || 'unknown',
      },
      rhythm: {
        hourBuckets,
        dowBuckets,
        peakHour,
        nightSharePct,
        activeDays: streaks.activeDays,
        longestStreakDays: streaks.longestStreak,
        busiestDay: streaks.busiestDay,
        busiestDayRuns: streaks.busiestDayCount,
        totalAgentHours: Number((totalRunDurationMs / 3600000).toFixed(1)),
        avgRunSeconds: timedRuns > 0 ? Math.round(totalRunDurationMs / timedRuns / 1000) : 0,
        longestRunMinutes: Math.round(longestRunMs / 60000),
        heatmap,
      },
      dna: {
        yoloPct,
        fullAccessThreads,
        approvalThreads,
        planModeThreads,
        humanMessages,
        agentPromptMessages,
        userMessages,
        assistantMessages,
        avgPromptChars: Math.round(totalUserChars / sampledUserCount),
        politePct: Number(((politeHits / sampledUserCount) * 100).toFixed(1)),
        urgentPct: Number(((urgentHits / sampledUserCount) * 100).toFixed(1)),
        continuePct: Number(((continueHits / sampledUserCount) * 100).toFixed(1)),
        maxThreadItems,
      },
      topProjects,
      archetype,
      roasts,
    };

    return stats;
  } finally {
    db.close();
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const opts = parseArgs(process.argv.slice(2));
  try {
    const stats = await extractStats(opts);
    const json = JSON.stringify(stats, null, 2);
    if (opts.out) {
      fs.mkdirSync(path.dirname(path.resolve(opts.out)), { recursive: true });
      fs.writeFileSync(opts.out, json, 'utf8');
      console.error(`Wrote stats to ${opts.out}`);
    } else {
      process.stdout.write(json + '\n');
    }
  } catch (err) {
    console.error(`[t3-code-wrapped] extract error: ${err.message}`);
    process.exit(1);
  }
}
