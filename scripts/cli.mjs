#!/usr/bin/env node
/**
 * T3 Code Wrapped — Zero-Dependency CLI
 *
 * Extracts local T3 Code stats strictly read-only (Node built-in `node:sqlite`,
 * with automatic fallback to Python 3 `sqlite3`) and compiles the interactive
 * Wrapped Story Deck + X Share Card Studio HTML.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractStats } from './extract.mjs';
import { renderHtml } from './render.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const opts = {
    demo: false,
    baseDir: process.env.T3_BASE_DIR || path.join(os.homedir(), '.t3'),
    dbPath: null,
    year: null,
    handle: '',
    theme: 'obsidian-rose',
    view: 'story',
    slide: 0,
    showProjects: false,
    repoCommand: 'npx skills add V3sr/t3-code-wrapped',
    outDir: path.join(process.cwd(), '.t3-wrapped'),
    jsonOnly: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--demo') opts.demo = true;
    else if (a === '--base-dir' && argv[i + 1]) opts.baseDir = argv[++i];
    else if (a === '--db' && argv[i + 1]) opts.dbPath = argv[++i];
    else if (a === '--year' && argv[i + 1]) opts.year = argv[++i];
    else if (a === '--all-time') opts.year = 'all';
    else if (a === '--handle' && argv[i + 1]) opts.handle = argv[++i];
    else if (a === '--theme' && argv[i + 1]) opts.theme = argv[++i];
    else if (a === '--view' && argv[i + 1]) opts.view = argv[++i];
    else if (a === '--slide' && argv[i + 1]) opts.slide = Number(argv[++i]);
    else if (a === '--show-projects') opts.showProjects = true;
    else if (a === '--repo-cmd' && argv[i + 1]) opts.repoCommand = argv[++i];
    else if ((a === '--out-dir' || a === '-o') && argv[i + 1]) opts.outDir = path.resolve(argv[++i]);
    else if (a === '--json-only') opts.jsonOnly = true;
    else if (a === '--help' || a === '-h') {
      console.log(`T3 Code Wrapped — Local-first analytics deck & viral X share card

Usage:
  node scripts/cli.mjs [options]

Options:
  --demo                 Render with anonymized demo dataset (no T3 DB needed)
  --year <YYYY>          Filter telemetry to a single calendar year
  --all-time             Include all recorded T3 Code history (default)
  --base-dir <path>      Custom T3 Code base directory (default: ~/.t3)
  --db <path>            Explicit path to statev2.sqlite
  --handle <@handle>     Display handle on X Card, Receipt & Reel
  --theme <id>           obsidian-rose | solar-eclipse | editorial-zine | chromatic-glass
  --view <id>            story | card | receipt (default: story)
  --slide <0-11>         Starting story chapter index (default: 0)
  --show-projects        Show project names instead of redacted labels
  --out-dir <path>       Output folder (default: ./.t3-wrapped)
  --json-only            Only write stats.json without rendering HTML
`);
      process.exit(0);
    }
  }
  return opts;
}

async function getStatsWithFallback(opts) {
  if (opts.demo) {
    return JSON.parse(fs.readFileSync(path.join(ROOT, 'examples', 'demo-stats.json'), 'utf8'));
  }
  try {
    return await extractStats({
      baseDir: opts.baseDir,
      dbPath: opts.dbPath,
      year: opts.year,
      handle: opts.handle,
    });
  } catch (err) {
    // Fallback to Python 3 sqlite3 if node:sqlite is unavailable (Node < 22.5)
    if (String(err?.code) === 'ERR_UNKNOWN_BUILTIN_MODULE' || String(err?.message).includes('node:sqlite')) {
      const pyScript = path.join(__dirname, 'extract.py');
      const pyArgs = [pyScript, '--base-dir', opts.baseDir, '--handle', opts.handle];
      if (opts.dbPath) pyArgs.push('--db', opts.dbPath);
      if (opts.year === 'all') pyArgs.push('--all-time');
      else if (opts.year) pyArgs.push('--year', String(opts.year));
      const pyBin = process.platform === 'win32' ? 'python' : 'python3';
      const stdout = execFileSync(pyBin, pyArgs, { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
      return JSON.parse(stdout);
    }
    throw err;
  }
}

const opts = parseArgs(process.argv.slice(2));
const stats = await getStatsWithFallback(opts);

fs.mkdirSync(opts.outDir, { recursive: true });
const jsonPath = path.join(opts.outDir, 'stats.json');
fs.writeFileSync(jsonPath, JSON.stringify(stats, null, 2), 'utf8');

if (opts.jsonOnly) {
  console.log(jsonPath);
  process.exit(0);
}

const html = renderHtml(stats, {
  theme: opts.theme,
  view: opts.view,
  slide: opts.slide,
  showProjects: opts.showProjects,
  repoCommand: opts.repoCommand,
});
const htmlPath = path.join(opts.outDir, 'wrapped.html');
fs.writeFileSync(htmlPath, html, 'utf8');

console.log(
  JSON.stringify(
    {
      htmlPath,
      jsonPath,
      archetype: stats.archetype.title,
      totalTokens: stats.headline.totalTokens,
      totalRuns: stats.headline.totalRuns,
      subagentsTotal: stats.fleet.subagentsTotal,
      topModel: stats.arena.topModel,
    },
    null,
    2
  )
);
