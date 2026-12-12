#!/usr/bin/env node
/**
 * Copy-paste check for src TS/TSX with a shrink-only baseline. A file may not gain lines that sit in a
 * block found 3 or more times (rule of three, root AGENTS.md > Code). Two copies are reported, not blocked.
 *
 *   node scripts/dup-check.mjs                               check the working tree
 *   node scripts/dup-check.mjs --rev <sha> --since <base>    check files changed since base (pre-push)
 *   node scripts/dup-check.mjs --tighten                     lower baselines to current counts
 *   node scripts/dup-check.mjs --report [path-part]          list copied blocks, 3+ copies first
 *   node scripts/dup-check.mjs --seed                        write today's counts as the baseline (adoption only)
 *
 * Games files keep their baseline in scripts/dup-baseline.games.json (private).
 */
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { baselineStore, revArgs, revTexts, touchedBetween, workingTreeTexts } from './baseline-lib.mjs';
import { isScanned, scan } from './dup/scan.mjs';

const store = baselineStore('dup-baseline.json');

const where = (g) => g.spans.map((s) => `${s.path}:${s.from}-${s.to}`).join('\n      ');

const args = process.argv.slice(2);
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { rev, since } = revArgs(args);
  const { result, groups } = scan(rev ? revTexts(rev, isScanned) : workingTreeTexts(isScanned));
  const counts = new Map([...result].map(([path, r]) => [path, r.many.size]));

  if (args.includes('--seed')) {
    store.seed(counts);
    process.exit(0);
  }
  if (args.includes('--tighten')) {
    const [lowered, dropped] = store.tighten(counts, (_, n) => n > 0);
    if (lowered || dropped) console.log(`dup-check: ${lowered} baseline(s) lowered, ${dropped} dropped`);
    process.exit(0);
  }
  if (args.includes('--report')) {
    const part = args[args.indexOf('--report') + 1] ?? '';
    const shown = groups.filter((g) => g.spans.some((s) => s.path.includes(part)));
    for (const g of shown.sort((a, b) => b.spans.length - a.spans.length)) console.log(`${g.spans.length}x  ${where(g)}\n`);
    process.exit(0);
  }

  const touched = rev && since ? touchedBetween(since, rev) : null;
  const baselines = store.load();
  const bad = [...counts].filter(([path, n]) => (!touched || touched.has(path)) && n > (baselines[path] ?? 0));
  if (!bad.length) process.exit(0);
  console.error('dup-check: copied code (rules: root AGENTS.md > Code, rule of three)');
  for (const [path, n] of bad) {
    console.error(`  ${path}: ${n} lines in blocks copied 3+ times (baseline ${baselines[path] ?? 0})`);
    for (const g of groups) if (g.kind === 'many' && g.spans.some((s) => s.path === path)) console.error(`      ${where(g)}\n`);
  }
  console.error('Make the repeated block a helper, a shared component or a data array. Do not raise the baseline.');
  process.exit(1);
}
