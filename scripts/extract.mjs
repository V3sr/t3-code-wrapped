#!/usr/bin/env node
/**
 * T3 Code Wrapped — Local Read-Only Telemetry Extractor (Zero Dependencies)
 *
 * Combines two strictly read-only local T3 Code data sources:
 *   1. `~/.t3/userdata/usage-scan-cache-v*.json` + `usage-model-rates.json`
 *      (full-year, cross-provider token telemetry, exact per-model USD pricing,
 *       deduped API calls, full daily streaks & circadian rhythm)
 *   2. `~/.t3/userdata/statev2.sqlite` (via Node built-in `node:sqlite`, readOnly)
 *      (T3-exclusive orchestration stats: subagents, worktrees, checkpoints, plans,
 *       YOLO full-access %, cross-provider handoffs, prompt DNA, plus tokens for
 *       providers not yet covered in usage-scan-cache such as Antigravity/Gemini)
 *
 * Zero network calls. Zero writes. Zero raw prompts or file paths exported.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function parseArgs(argv) {
  const opts = {
    baseDir: process.env.T3_BASE_DIR || path.join(os.homedir(), '.t3'),
    dbPath: null,
    year: null,
    out: null,
    handle: '',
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

function findLatestUsageCache(userdataDir) {
  if (!fs.existsSync(userdataDir)) return null;
  const entries = fs.readdirSync(userdataDir);
  let best = null;
  let bestVer = -1;
  for (const name of entries) {
    const m = /^usage-scan-cache-v(\d+)\.json$/i.exec(name);
    if (m) {
      const ver = Number(m[1]);
      if (ver > bestVer) {
        bestVer = ver;
        best = path.join(userdataDir, name);
      }
    }
  }
  return best;
}

function loadModelRates(userdataDir) {
  const ratesPath = path.join(userdataDir, 'usage-model-rates.json');
  if (!fs.existsSync(ratesPath)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(ratesPath, 'utf8'));
    return raw && typeof raw === 'object' ? raw.document || raw : null;
  } catch {
    return null;
  }
}

function lookupRate(ratesDoc, modelName) {
  if (!ratesDoc || !modelName) return null;
  return (
    ratesDoc[modelName] ||
    ratesDoc[`anthropic/${modelName}`] ||
    ratesDoc[`openai/${modelName}`] ||
    ratesDoc[`google/${modelName}`] ||
    ratesDoc[`xai/${modelName}`] ||
    null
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
        `${subagentsTotal.toLocaleString('en-US')} subagents dispatched across your fleet`,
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
        `${plansCount.toLocaleString('en-US')} structured plans drafted in the quiet hours`,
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
        `Longest marathon thread hit ${maxThreadItems.toLocaleString('en-US')} items`,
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

  if (m.longestStreakDays >= 45) {
    roasts.push(`${m.longestStreakDays}-day streak. Your agents have better attendance than most offices.`);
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

const SAFE_SIGNATURE_VOCAB = new Set([
  'fix', 'build', 'check', 'test', 'update', 'create', 'clean', 'verify', 'refactor',
  'optimize', 'polish', 'deploy', 'push', 'commit', 'merge', 'ship', 'debug', 'audit',
  'review', 'design', 'research', 'plan', 'implement', 'improve', 'upgrade', 'redesign',
  'prototype', 'export', 'render', 'animate', 'style', 'layout', 'mobile', 'desktop',
  'local', 'redo', 'retry', 'continue', 'proceed', 'stop', 'undo', 'revert', 'please',
  'thanks', 'explain', 'compare', 'analyze', 'search', 'automate', 'sync', 'delete',
  'launch', 'install', 'setup', 'script', 'skill', 'agent', 'subagent', 'worktree',
  'branch', 'repo', 'readme', 'video', 'audio', 'theme', 'story', 'wrapped', 'receipt',
]);

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function buildMonthlySeries(dailyCalls, dailyTokens) {
  const mCalls = new Map();
  const mTokens = new Map();
  for (const [dk, c] of dailyCalls.entries()) {
    const ym = dk.slice(0, 7);
    mCalls.set(ym, (mCalls.get(ym) || 0) + c);
  }
  for (const [dk, t] of dailyTokens.entries()) {
    const ym = dk.slice(0, 7);
    mTokens.set(ym, (mTokens.get(ym) || 0) + t);
  }
  const keys = [...new Set([...mCalls.keys(), ...mTokens.keys()])].sort();
  if (keys.length === 0) return [];
  // Fill contiguous months from first to last (cap at 12 most recent months)
  const [sy, sm] = keys[0].split('-').map(Number);
  const [ey, em] = keys[keys.length - 1].split('-').map(Number);
  const series = [];
  let y = sy;
  let m = sm;
  while (y < ey || (y === ey && m <= em)) {
    const ym = `${y}-${String(m).padStart(2, '0')}`;
    series.push({
      month: ym,
      label: MONTH_SHORT[m - 1] || ym,
      tokens: mTokens.get(ym) || 0,
      calls: mCalls.get(ym) || 0,
    });
    m += 1;
    if (m > 12) { m = 1; y += 1; }
    if (series.length > 24) break;
  }
  return series.slice(-12);
}

function toLocalPartsFromMs(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return {
    year: y,
    dateKey: `${y}-${m}-${day}`,
    hour: d.getHours(),
    dow: d.getDay(),
    ms: d.getTime(),
  };
}

function toLocalParts(isoString) {
  if (!isoString) return null;
  const ms = Date.parse(isoString);
  return toLocalPartsFromMs(ms);
}

/**
 * Parse T3 Code's official `usage-scan-cache-v*.json` (strictly read-only).
 * Compact row format:
 *   [tsMs, modelIdx, sessionIdx, uncachedInput, cacheRead, cacheCreate, output, reasoning, dedupeKey, directCostUsd, ...]
 */
function parseUsageScanCache(cachePath, ratesDoc, filterYear) {
  if (!cachePath) return null;
  const data = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
  if (!data || typeof data !== 'object' || !data.files) return null;

  const models = Array.isArray(data.models) ? data.models : [];
  const byDedupeKey = new Map();
  const noKeyRows = [];

  for (const fv of Object.values(data.files)) {
    if (!fv || !Array.isArray(fv.r)) continue;
    const provRaw = fv.p || '';
    for (const row of fv.r) {
      if (!Array.isArray(row) || row.length < 8) continue;
      const ts = Number(row[0] || 0);
      const lp = toLocalPartsFromMs(ts);
      if (filterYear && lp && lp.year !== filterYear) continue;

      const dk = row.length > 8 ? row[8] : null;
      const tot = (Number(row[3]) || 0) + (Number(row[4]) || 0) + (Number(row[5]) || 0) + (Number(row[6]) || 0);
      if (dk) {
        const prev = byDedupeKey.get(dk);
        if (!prev || tot > prev.tot) {
          byDedupeKey.set(dk, { row, provRaw, lp, tot });
        }
      } else {
        noKeyRows.push({ row, provRaw, lp, tot });
      }
    }
  }

  let freshInputTokens = 0;
  let cachedInputTokens = 0;
  let cacheCreationTokens = 0;
  let outputTokens = 0;
  let reasoningTokens = 0;
  let totalCalls = 0;
  let exactApiUsd = 0;
  let exactCacheSavedUsd = 0;
  let earliestMs = Infinity;
  let latestMs = 0;

  const coveredFamilies = new Set();
  const providerTokens = new Map();
  const providerCalls = new Map();
  const modelTokens = new Map();
  const modelCalls = new Map();
  const hourBuckets = new Array(24).fill(0);
  const dowBuckets = new Array(7).fill(0);
  const dailyCalls = new Map();
  const dailyTokens = new Map();

  function ingest(item) {
    const { row, provRaw, lp } = item;
    const mi = row[1];
    const modelName = typeof mi === 'number' && mi >= 0 && mi < models.length ? models[mi] : '';
    const family = normalizeProviderFamily(provRaw, modelName);
    coveredFamilies.add(family);

    const inp = Number(row[3]) || 0;
    const cr = Number(row[4]) || 0;
    const cc = Number(row[5]) || 0;
    const out = Number(row[6]) || 0;
    const reas = Number(row[7]) || 0;
    const rowTok = inp + cr + cc + out;

    freshInputTokens += inp;
    cachedInputTokens += cr;
    cacheCreationTokens += cc;
    outputTokens += out;
    reasoningTokens += reas;
    totalCalls += 1;

    providerTokens.set(family, (providerTokens.get(family) || 0) + rowTok);
    providerCalls.set(family, (providerCalls.get(family) || 0) + 1);
    if (modelName) {
      modelTokens.set(modelName, (modelTokens.get(modelName) || 0) + rowTok);
      modelCalls.set(modelName, (modelCalls.get(modelName) || 0) + 1);
    }

    const directCost = row.length > 9 && typeof row[9] === 'number' && row[9] > 0 ? row[9] : 0;
    const rate = lookupRate(ratesDoc, modelName);
    if (directCost > 0) {
      exactApiUsd += directCost;
      if (rate && (rate.input_cost_per_token || 0) > (rate.cache_read_input_token_cost || 0)) {
        exactCacheSavedUsd += cr * ((rate.input_cost_per_token || 0) - (rate.cache_read_input_token_cost || 0));
      } else {
        exactCacheSavedUsd += (cr / 1e6) * 2.7;
      }
    } else if (rate) {
      const ic = Number(rate.input_cost_per_token || 0);
      const oc = Number(rate.output_cost_per_token || 0);
      const crc = Number(rate.cache_read_input_token_cost || 0);
      const ccc = Number(rate.cache_creation_input_token_cost || ic);
      exactApiUsd += inp * ic + cr * crc + cc * ccc + out * oc;
      if (ic > crc) exactCacheSavedUsd += cr * (ic - crc);
    } else {
      exactApiUsd += (inp / 1e6) * 3.0 + (cc / 1e6) * 3.75 + (cr / 1e6) * 0.3 + (out / 1e6) * 15.0;
      exactCacheSavedUsd += (cr / 1e6) * 2.7;
    }

    if (lp) {
      hourBuckets[lp.hour] += 1;
      dowBuckets[lp.dow] += 1;
      dailyCalls.set(lp.dateKey, (dailyCalls.get(lp.dateKey) || 0) + 1);
      dailyTokens.set(lp.dateKey, (dailyTokens.get(lp.dateKey) || 0) + rowTok);
      if (lp.ms < earliestMs) earliestMs = lp.ms;
      if (lp.ms > latestMs) latestMs = lp.ms;
    }
  }

  for (const item of byDedupeKey.values()) ingest(item);
  for (const item of noKeyRows) ingest(item);

  return {
    version: data.version || 0,
    totalCalls,
    freshInputTokens,
    cachedInputTokens,
    cacheCreationTokens,
    outputTokens,
    reasoningTokens,
    exactApiUsd,
    exactCacheSavedUsd,
    coveredFamilies,
    providerTokens,
    providerCalls,
    modelTokens,
    modelCalls,
    hourBuckets,
    dowBuckets,
    dailyCalls,
    dailyTokens,
    earliestMs,
    latestMs,
  };
}

export async function extractStats(opts) {
  const { DatabaseSync } = await import('node:sqlite');
  const dbPath = resolveDbPath(opts);
  const userdataDir = path.dirname(dbPath);
  const dbSizeBytes = fs.statSync(dbPath).size;
  const filterYear = opts.year && opts.year !== 'all' ? Number(opts.year) : null;

  // 0. Official T3 usage-scan-cache + model rates (if present)
  const ratesDoc = loadModelRates(userdataDir);
  const usageCachePath = findLatestUsageCache(userdataDir);
  const usageCache = parseUsageScanCache(usageCachePath, ratesDoc, filterYear);

  const db = new DatabaseSync(dbPath, { readOnly: true });

  try {
    const tables = new Set(
      db
        .prepare("SELECT name FROM sqlite_master WHERE type='table'")
        .all()
        .map((r) => r.name)
    );

    if (!tables.has('orchestration_v2_projection_threads')) {
      throw new Error(
        'Legacy V1 state.sqlite detected without V2 projections. Please update T3 Code or run scripts/extract.py.'
      );
    }

    // 1. Projects
    const projectMap = new Map();
    if (tables.has('projection_projects')) {
      const projRows = db
        .prepare(`SELECT project_id, title FROM projection_projects WHERE deleted_at IS NULL`)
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
           created_at, updated_at,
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
    let earliestMs = usageCache ? usageCache.earliestMs : Infinity;
    let latestMs = usageCache ? usageCache.latestMs : 0;
    const threadProjectLookup = new Map();

    for (const t of threadRows) {
      const p = toLocalParts(t.created_at || t.updated_at);
      if (filterYear && p && p.year !== filterYear) continue;
      totalThreads += 1;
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

    // 3. Runs (status, duration, projects, and fallback model/rhythm stats)
    const runRows = db
      .prepare(
        `SELECT
           thread_id, provider, status, requested_at, completed_at,
           json_extract(payload_json, '$.modelSelection.model') AS model
         FROM orchestration_v2_projection_runs`
      )
      .all();

    const runProviderCounts = new Map();
    const runModelCounts = new Map();
    const statusCounts = new Map();
    const runHourBuckets = new Array(24).fill(0);
    const runDowBuckets = new Array(7).fill(0);
    const runDailyCounts = new Map();
    let totalRuns = 0;
    let totalRunDurationMs = 0;
    let longestRunMs = 0;
    let timedRuns = 0;

    for (const r of runRows) {
      const lp = toLocalParts(r.requested_at || r.completed_at);
      if (filterYear && lp && lp.year !== filterYear) continue;
      totalRuns += 1;

      const family = normalizeProviderFamily(r.provider, r.model);
      runProviderCounts.set(family, (runProviderCounts.get(family) || 0) + 1);
      if (r.model) runModelCounts.set(r.model, (runModelCounts.get(r.model) || 0) + 1);
      const st = r.status || 'unknown';
      statusCounts.set(st, (statusCounts.get(st) || 0) + 1);

      const projId = threadProjectLookup.get(r.thread_id);
      if (projId && projectMap.has(projId)) {
        projectMap.get(projId).runs += 1;
      }

      if (lp) {
        runHourBuckets[lp.hour] += 1;
        runDowBuckets[lp.dow] += 1;
        runDailyCounts.set(lp.dateKey, (runDailyCounts.get(lp.dateKey) || 0) + 1);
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

    // 4. Token Accounting:
    //    If usage-scan-cache exists, use its full-year deduped token ledger AND merge
    //    only provider families NOT covered by usage-scan-cache (e.g., Antigravity/Gemini)
    //    from `orchestration_v2_projection_provider_turns` via `run_attempts` (zero double-counting).
    let freshInputTokens = 0;
    let cachedInputTokens = 0;
    let cacheCreationTokens = 0;
    let outputTokens = 0;
    let reasoningTokens = 0;
    let providerTurns = 0;
    let estimatedApiUsd = 0;
    let estimatedCacheSavedUsd = 0;
    let totalApiCalls = 0;

    const arenaProviderWeight = new Map();
    const arenaModelWeight = new Map();
    const arenaModelMeta = new Map();
    const hourBuckets = usageCache ? [...usageCache.hourBuckets] : [...runHourBuckets];
    const dowBuckets = usageCache ? [...usageCache.dowBuckets] : [...runDowBuckets];
    const dailyActivity = usageCache ? new Map(usageCache.dailyCalls) : new Map(runDailyCounts);
    const dailyTokens = usageCache ? new Map(usageCache.dailyTokens) : new Map();
    let arenaMetric = usageCache ? 'tokens' : 'runs';

    if (usageCache) {
      freshInputTokens = usageCache.freshInputTokens;
      cachedInputTokens = usageCache.cachedInputTokens;
      cacheCreationTokens = usageCache.cacheCreationTokens;
      outputTokens = usageCache.outputTokens;
      reasoningTokens = usageCache.reasoningTokens;
      estimatedApiUsd = usageCache.exactApiUsd;
      estimatedCacheSavedUsd = usageCache.exactCacheSavedUsd;
      totalApiCalls = usageCache.totalCalls;

      for (const [fam, tok] of usageCache.providerTokens.entries()) {
        arenaProviderWeight.set(fam, tok);
      }
      for (const [m, tok] of usageCache.modelTokens.entries()) {
        arenaModelWeight.set(m, tok);
        arenaModelMeta.set(m, { provider: normalizeProviderFamily('', m), calls: usageCache.modelCalls.get(m) || 0 });
      }

      // Merge uncovered provider families (such as Antigravity/Gemini) cleanly from SQLite
      if (
        tables.has('orchestration_v2_projection_provider_turns') &&
        tables.has('orchestration_v2_projection_run_attempts')
      ) {
        const yearClause = filterYear ? `WHERE substr(COALESCE(pt.started_at, pt.completed_at), 1, 4) = '${filterYear}'` : '';
        const extraRows = db
          .prepare(
            `SELECT
               ra.provider AS provider,
               json_extract(r.payload_json, '$.modelSelection.model') AS model,
               COALESCE(pt.started_at, pt.completed_at) AS ts,
               COALESCE(json_extract(pt.payload_json, '$.turnTokenUsage.inputTokens'), json_extract(pt.payload_json, '$.tokenUsage.inputTokens'), 0) AS inp,
               COALESCE(json_extract(pt.payload_json, '$.turnTokenUsage.outputTokens'), json_extract(pt.payload_json, '$.tokenUsage.outputTokens'), 0) AS outp,
               COALESCE(json_extract(pt.payload_json, '$.turnTokenUsage.cachedInputTokens'), json_extract(pt.payload_json, '$.tokenUsage.cachedInputTokens'), 0) AS cached,
               COALESCE(json_extract(pt.payload_json, '$.turnTokenUsage.cacheCreationTokens'), 0) AS cache_write,
               COALESCE(json_extract(pt.payload_json, '$.turnTokenUsage.reasoningTokens'), json_extract(pt.payload_json, '$.tokenUsage.reasoningOutputTokens'), 0) AS reasoning
             FROM orchestration_v2_projection_provider_turns pt
             JOIN orchestration_v2_projection_run_attempts ra ON pt.run_attempt_id = ra.attempt_id
             LEFT JOIN orchestration_v2_projection_runs r ON ra.run_id = r.run_id
             ${yearClause}`
          )
          .all();

        for (const er of extraRows) {
          providerTurns += 1;
          const fam = normalizeProviderFamily(er.provider, er.model);
          if (usageCache.coveredFamilies.has(fam)) continue; // Avoid double-counting!

          const inpTotal = Number(er.inp || 0);
          const outp = Number(er.outp || 0);
          const cached = Number(er.cached || 0);
          const cw = Number(er.cache_write || 0);
          const reas = Number(er.reasoning || 0);
          const fresh = Math.max(0, inpTotal - cached - cw);
          const turnTok = inpTotal + outp;
          if (turnTok <= 0) continue;

          freshInputTokens += fresh;
          cachedInputTokens += cached;
          cacheCreationTokens += cw;
          outputTokens += outp;
          reasoningTokens += reas;
          totalApiCalls += 1;

          arenaProviderWeight.set(fam, (arenaProviderWeight.get(fam) || 0) + turnTok);
          if (er.model) {
            arenaModelWeight.set(er.model, (arenaModelWeight.get(er.model) || 0) + turnTok);
            const prev = arenaModelMeta.get(er.model) || { provider: fam, calls: 0 };
            prev.calls += 1;
            arenaModelMeta.set(er.model, prev);
          }

          const rate = lookupRate(ratesDoc, er.model);
          if (rate) {
            const ic = Number(rate.input_cost_per_token || 0);
            const oc = Number(rate.output_cost_per_token || 0);
            const crc = Number(rate.cache_read_input_token_cost || 0);
            const ccc = Number(rate.cache_creation_input_token_cost || ic);
            estimatedApiUsd += fresh * ic + cached * crc + cw * ccc + outp * oc;
            if (ic > crc) estimatedCacheSavedUsd += cached * (ic - crc);
          } else {
            estimatedApiUsd += (fresh / 1e6) * 2.0 + (cached / 1e6) * 0.2 + (outp / 1e6) * 12.0;
            estimatedCacheSavedUsd += (cached / 1e6) * 1.8;
          }

          const lp = toLocalParts(er.ts);
          if (lp) {
            hourBuckets[lp.hour] += 1;
            dowBuckets[lp.dow] += 1;
            dailyActivity.set(lp.dateKey, (dailyActivity.get(lp.dateKey) || 0) + 1);
            dailyTokens.set(lp.dateKey, (dailyTokens.get(lp.dateKey) || 0) + turnTok);
          }
        }
      }
    } else if (tables.has('orchestration_v2_projection_provider_turns')) {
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
        const inpTotal = Number(tokRow.inp || 0);
        outputTokens = Number(tokRow.outp || 0);
        cachedInputTokens = Number(tokRow.cached || 0);
        cacheCreationTokens = Number(tokRow.cache_write || 0);
        reasoningTokens = Number(tokRow.reasoning || 0);
        freshInputTokens = Math.max(0, inpTotal - cachedInputTokens - cacheCreationTokens);
        estimatedApiUsd =
          (freshInputTokens / 1e6) * 3.0 +
          (cacheCreationTokens / 1e6) * 3.75 +
          (cachedInputTokens / 1e6) * 0.3 +
          (outputTokens / 1e6) * 15.0;
        estimatedCacheSavedUsd = (cachedInputTokens / 1e6) * 2.7;
      }
      for (const [fam, cnt] of runProviderCounts.entries()) arenaProviderWeight.set(fam, cnt);
      for (const [m, cnt] of runModelCounts.entries()) {
        arenaModelWeight.set(m, cnt);
        arenaModelMeta.set(m, { provider: normalizeProviderFamily('', m), calls: cnt });
      }
    }

    const inputTokens = freshInputTokens + cachedInputTokens + cacheCreationTokens;
    const totalTokens = inputTokens + outputTokens;
    const cacheHitRatePct = inputTokens > 0 ? Math.min(100, (cachedInputTokens / inputTokens) * 100) : 0;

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
    const wordCounts = new Map();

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

      const userSample = db
        .prepare(
          `SELECT
             length(json_extract(payload_json, '$.text')) AS len,
             lower(substr(json_extract(payload_json, '$.text'), 1, 500)) AS head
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
        const h300 = h.slice(0, 300);
        if (/\b(please|pls|thanks|thank you|appreciate|ty)\b/.test(h300)) politeHits += 1;
        if (/\b(fix|broken|bug|error|undo|revert|wrong|nope|stop|fail)\b/.test(h300)) urgentHits += 1;
        if (/^(continue|go on|keep going|proceed|yes|yep|yeah|ok|okay|lgtm|do it|go ahead)\b/.test(h300.trim())) {
          continueHits += 1;
        }
        const matched = new Set(h.match(/\b[a-z]{3,16}\b/g) || []);
        for (const w of matched) {
          if (SAFE_SIGNATURE_VOCAB.has(w)) {
            wordCounts.set(w, (wordCounts.get(w) || 0) + 1);
          }
        }
      }
      sampledUserCount = userSample.length || 1;
    }
    const topWords = [...wordCounts.entries()]
      .map(([word, count]) => ({ word, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
    const userMessages = humanMessages || agentPromptMessages;

    // 7. Sort providers, models, projects, and compute derived rates
    const totalArenaWeight = [...arenaProviderWeight.values()].reduce((a, b) => a + b, 0) || 1;
    const providers = [...arenaProviderWeight.entries()]
      .map(([name, weight]) => ({
        name,
        runs: runProviderCounts.get(name) || 0,
        tokens: arenaMetric === 'tokens' ? weight : 0,
        sharePct: Number(((weight / totalArenaWeight) * 100).toFixed(1)),
      }))
      .sort((a, b) => b.sharePct - a.sharePct);

    const totalModelWeight = [...arenaModelWeight.values()].reduce((a, b) => a + b, 0) || 1;
    const topModels = [...arenaModelWeight.entries()]
      .map(([model, weight]) => {
        const meta = arenaModelMeta.get(model) || { provider: normalizeProviderFamily('', model), calls: 0 };
        return {
          model,
          provider: meta.provider,
          runs: meta.calls || runModelCounts.get(model) || 0,
          tokens: arenaMetric === 'tokens' ? weight : 0,
          sharePct: Number(((weight / totalModelWeight) * 100).toFixed(1)),
        };
      })
      .sort((a, b) => b.sharePct - a.sharePct)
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
      heatmap.push({ date: key, count: dailyActivity.get(key) || 0, tokens: dailyTokens.get(key) || 0 });
    }

    const streaks = computeStreaks(dailyActivity);
    const busiestDayTokens = streaks.busiestDay ? dailyTokens.get(streaks.busiestDay) || 0 : 0;
    const monthly = buildMonthlySeries(dailyActivity, dailyTokens);
    const peakMonth = monthly.reduce((best, cur) => ((cur.tokens || cur.calls) > (best.tokens || best.calls) ? cur : best), monthly[0] || { month: '', label: 'n/a', tokens: 0, calls: 0 });

    let peakHour = 0;
    for (let h = 1; h < 24; h++) {
      if (hourBuckets[h] > hourBuckets[peakHour]) peakHour = h;
    }
    const totalHourEvents = hourBuckets.reduce((a, b) => a + b, 0) || 1;
    const nightHours = [22, 23, 0, 1, 2, 3, 4];
    const nightEvents = nightHours.reduce((s, h) => s + hourBuckets[h], 0);
    const nightSharePct = Number(((nightEvents / totalHourEvents) * 100).toFixed(1));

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
      longestStreakDays: streaks.longestStreak,
      dbSizeGb: Number((dbSizeBytes / 1e9).toFixed(2)),
      politePct: Number(((politeHits / sampledUserCount) * 100).toFixed(1)),
      humanMessages,
      nightSharePct,
    });

    const stats = {
      schemaVersion: 2,
      telemetrySource: usageCache ? `usage-scan-cache-v${usageCache.version}+statev2` : 'statev2',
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
        estimatedApiUsd: Math.round(estimatedApiUsd),
        estimatedCacheSavedUsd: Math.round(estimatedCacheSavedUsd),
        totalApiCalls: totalApiCalls || providerTurns,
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
        metric: arenaMetric,
        totalModelsCount: arenaModelWeight.size,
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
        busiestDayTokens,
        monthly,
        peakMonth,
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
        topWords,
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
