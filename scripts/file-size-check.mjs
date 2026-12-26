#!/usr/bin/env node
/**
 * Scoped file-size limits with a shrink-only baseline for files that were already over.
 *
 *   node scripts/file-size-check.mjs              check the working tree (tracked + untracked, not ignored)
 *   node scripts/file-size-check.mjs --rev <sha> [--since <base>]  check a commit tree, only files changed since base (pre-push)
 *   node scripts/file-size-check.mjs --tighten    lower baselines to current sizes, drop files now under limit
 *   node scripts/file-size-check.mjs --report     list every file over its limit with its baseline
 *
 * A file past 90% of its limit warns on stderr with a split-now hint; only going over the limit or baseline fails.
 *
 * Private paths (games-paths.txt, unreleased scheduled features) keep their baseline in scripts/file-size-baseline.games.json.
 */
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exitWith, useHints } from './agent-hint.mjs';
import { baselineStore, revArgs, revTexts, touchedBetween, workingTreeTexts } from './baseline-lib.mjs';
import { tightenHint, verdictHint } from './findings-gate.mjs';

const store = baselineStore('file-size-baseline.json');

// First match wins. Limits come from the repo's own spread (p90 to p97 per kind), not one number for everything.
export const SCOPES = [
  { id: 'exempt', limit: Infinity, test: (p) => /^(imports|infra|website)\//.test(p) || p.endsWith('.d.ts') || p.includes('/gen/') },
  { id: 'test', limit: 800, test: (p) => /\.test\.[cm]?[jt]sx?$/.test(p) || p.includes('/test-harness/') || /(^|\/)tests\//.test(p) },
  { id: 'rust', limit: 800, test: (p) => p.endsWith('.rs') },
  { id: 'store', limit: 700, test: (p) => /^src\/store\//.test(p) || /(Slice|Store)\.ts$/.test(p) },
  { id: 'hook', limit: 400, test: (p) => /(^|\/)use[A-Z][^/]*\.tsx?$/.test(p) },
  { id: 'component', limit: 500, test: (p) => p.endsWith('.tsx') },
  { id: 'astro', limit: 600, test: (p) => p.endsWith('.astro') },
  { id: 'css', limit: 1000, test: (p) => p.endsWith('.css') },
  { id: 'script', limit: 400, test: (p) => /^scripts\/.*\.[cm]?js$/.test(p) },
  { id: 'module', limit: 500, test: (p) => /\.[cm]?[jt]s$/.test(p) },
];

export function scopeFor(path) {
  return SCOPES.find((s) => s.test(path)) ?? null;
}

const limited = (path) => (scopeFor(path)?.limit ?? Infinity) !== Infinity;

/** Inline `#[cfg(test)] mod tests` is idiomatic Rust; only the code above it counts. */
export function countLines(path, text) {
  const lines = text.split('\n');
  if (lines.at(-1) === '') lines.pop();
  if (!path.endsWith('.rs')) return lines.length;
  for (let i = 0; i < lines.length - 1; i++) {
    if (/^#\[cfg\(test\)\]\s*$/.test(lines[i]) && /^mod tests\b/.test(lines[i + 1].trim())) return i;
  }
  return lines.length;
}

export function findViolations(sizes, baselines) {
  const bad = [];
  for (const [path, lines] of sizes) {
    const scope = scopeFor(path);
    const allowed = Math.max(scope.limit, baselines[path] ?? 0);
    if (lines <= allowed) continue;
    bad.push({ path, lines, scope: scope.id, limit: scope.limit, baseline: baselines[path] ?? null });
  }
  return bad.sort((a, b) => b.lines - a.lines);
}

/** Share of the limit past which a file draws a split-now warning (never a failure). */
export const WARN_AT = 0.9;

/** Files above WARN_AT of their limit that are not already over it; lockfiles cannot be split. */
export function findNearLimit(sizes) {
  const near = [];
  for (const [path, lines] of sizes) {
    if (path.endsWith('.lock')) continue;
    const { limit } = scopeFor(path);
    if (lines > limit * WARN_AT && lines <= limit) near.push({ path, lines, limit });
  }
  return near.sort((a, b) => b.lines / b.limit - a.lines / a.limit);
}

const args = process.argv.slice(2);
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  useHints();
  const { rev, since } = revArgs(args);
  const texts = rev ? revTexts(rev, limited) : workingTreeTexts(limited);
  const sizes = new Map([...texts].map(([path, text]) => [path, countLines(path, text)]));
  // Pushes only answer for files they touch; untouched oversized files never block unrelated work.
  if (rev && since) {
    const touched = touchedBetween(since, rev);
    for (const path of [...sizes.keys()]) if (!touched.has(path)) sizes.delete(path);
  }
  if (args.includes('--tighten')) {
    const [lowered, dropped] = store.tighten(sizes, (path, n) => n > scopeFor(path).limit);
    if (lowered || dropped) console.log(`file-size: ${lowered} baseline(s) lowered, ${dropped} dropped`);
    exitWith(0, tightenHint('file-size-check', lowered, dropped));
  }
  const baselines = store.load();
  if (args.includes('--report')) {
    let over = 0;
    for (const [path, lines] of [...sizes].sort((a, b) => b[1] - a[1])) {
      const scope = scopeFor(path);
      if (lines <= scope.limit) continue;
      console.log(`${String(lines).padStart(5)}  ${scope.id.padEnd(9)} limit ${scope.limit}  base ${baselines[path] ?? '-'}  ${path}`);
      over++;
    }
    exitWith(0, `${over} file(s) above are over their scoped limit; this report blocks nothing, and only files that grow past their baseline fail a push.`);
  }
  const bad = findViolations(sizes, baselines);
  const verdict = verdictHint('file-size-check', bad.map((v) => v.path), rev ? 'the files this push changes' : 'the working tree');
  const near = findNearLimit(sizes);
  if (near.length) {
    console.error(`file-size: warning, past ${Math.round(WARN_AT * 100)}% of the limit (does not block)`);
    for (const n of near) console.error(`  ${n.path}: ${n.lines}/${n.limit} lines (${Math.round((n.lines / n.limit) * 100)}%)`);
  }
  if (!bad.length && near.length) {
    const shown = near.slice(0, 3).map((n) => n.path).join(', ') + (near.length > 3 ? ', ...' : '');
    exitWith(0, `file-size-check passed but ${near.length} file(s) are past ${Math.round(WARN_AT * 100)}% of their limit (${shown}); split now by moving the section you are working in to its own file, before the next edit blocks a push.`);
  }
  if (!bad.length) exitWith(0, verdict);
  console.error('file-size: over the scoped limit (rules: root AGENTS.md > Code)');
  for (const v of bad) {
    const why = v.baseline == null ? `new or newly over; ${v.scope} limit ${v.limit}` : `grew past its baseline ${v.baseline}`;
    console.error(`  ${v.path}: ${v.lines} lines (${why})`);
  }
  console.error('Split the file: move the section you are working in to its own file. Do not squeeze lines, raise a limit or raise a baseline.');
  exitWith(1, verdict);
}
