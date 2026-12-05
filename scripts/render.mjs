#!/usr/bin/env node
/**
 * T3 Code Wrapped — HTML Renderer (Zero Dependencies)
 *
 * Injects extracted JSON stats into templates/wrapped.html to produce a single
 * self-contained HTML artifact (interactive Story Deck + 1200x675 / 2400x1350 X Share Card).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

export function renderHtml(stats, options = {}) {
  const templatePath = path.join(ROOT, 'templates', 'wrapped.html');
  const template = fs.readFileSync(templatePath, 'utf8');
  const viewAlias = options.view === 'deck' ? 'story' : (options.view || 'story');
  const config = {
    defaultView: viewAlias, // 'story' | 'card' | 'receipt'
    defaultTheme: options.theme || 'obsidian-rose', // 'obsidian-rose' | 'solar-eclipse' | 'editorial-zine' | 'chromatic-glass'
    defaultSlide: Number.isFinite(Number(options.slide)) ? Number(options.slide) : 0,
    privacySafe: options.showProjects ? false : true,
    repoCommand: options.repoCommand || 'npx skills add V3sr/t3-code-wrapped',
    chromeFree: Boolean(options.chromeFree),
  };

  // Safe JSON serialization preventing </script> breakouts
  const safeStats = JSON.stringify(stats).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
  const safeConfig = JSON.stringify(config).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');

  return template
    .replace('/*__T3_WRAPPED_STATS__*/null', safeStats)
    .replace('/*__T3_WRAPPED_CONFIG__*/{}', safeConfig);
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const args = process.argv.slice(2);
  let input = path.join(ROOT, 'examples', 'demo-stats.json');
  let out = path.join(ROOT, '.t3-wrapped', 'wrapped.html');
  let theme = 'obsidian-rose';
  let view = 'story';
  let slide = 0;
  let showProjects = false;
  let chromeFree = false;
  let repoCommand = 'npx skills add V3sr/t3-code-wrapped';

  for (let i = 0; i < args.length; i++) {
    if ((args[i] === '--in' || args[i] === '-i') && args[i + 1]) input = args[++i];
    else if ((args[i] === '--out' || args[i] === '-o') && args[i + 1]) out = args[++i];
    else if (args[i] === '--theme' && args[i + 1]) theme = args[++i];
    else if (args[i] === '--view' && args[i + 1]) view = args[++i];
    else if (args[i] === '--slide' && args[i + 1]) slide = Number(args[++i]);
    else if (args[i] === '--show-projects') showProjects = true;
    else if (args[i] === '--chrome-free') chromeFree = true;
    else if (args[i] === '--repo-cmd' && args[i + 1]) repoCommand = args[++i];
  }

  const stats = JSON.parse(fs.readFileSync(input, 'utf8'));
  const html = renderHtml(stats, { theme, view, slide, showProjects, chromeFree, repoCommand });
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, html, 'utf8');
  console.log(path.resolve(out));
}
