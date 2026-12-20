/**
 * Shrink-only gate shared by knip-check, lint-check, complexity-check and text-check: each finding is
 * one line under a file, and a file may not hold more findings (or, with `weigh`, more summed weight)
 * than its baseline in scripts/<name>.
 *
 *   --seed       write today's counts as the baseline (adoption only)
 *   --tighten    lower baselines to current counts
 */
import { commandName, setHint } from './agent-hint.mjs';
import { baselineStore } from './baseline-lib.mjs';

/** Shared closing hint for --tighten in every shrink-only check. */
export function tightenHint(name, lowered, dropped) {
  return lowered || dropped
    ? `${name} lowered ${lowered} baseline(s) and dropped ${dropped}; commit the changed baseline file with this work.`
    : `${name} baselines already match the tree; nothing to lower.`;
}

/** Shared closing hint for a check that passed or blocked, naming the first few files to fix. */
export function verdictHint(name, badPaths, scope) {
  if (!badPaths.length) return `${name} found nothing over its baseline in ${scope}; nothing to fix.`;
  const shown = badPaths.slice(0, 3).join(', ') + (badPaths.length > 3 ? ', ...' : '');
  return `${name} blocked ${badPaths.length} file(s) (${shown}); fix what is listed above without raising a baseline, then rerun \`${commandName()}\`.`;
}

/** `findings` maps repo path to finding lines; `touched` limits the check to those paths when set. */
export function gate({ label, baseline, findings, args, touched = null, fix, weigh = () => 1 }) {
  const name = label.split(':')[0];
  const store = baselineStore(baseline);
  const counts = new Map([...findings].map(([path, lines]) => [path, lines.reduce((sum, line) => sum + weigh(line), 0)]));
  if (touched && (args.includes('--seed') || args.includes('--tighten'))) {
    console.error(`${label}: --seed and --tighten need a full scan, not --rev/--since`);
    setHint(`Nothing was written; rerun \`${commandName()} --tighten\` (or --seed) without --rev and --since.`);
    return 1;
  }
  if (args.includes('--seed')) {
    store.seed(counts);
    setHint(`${name} wrote today's counts into scripts/${baseline}; seeding is for adopting a new check only, so commit it only if that is the job.`);
    return 0;
  }
  if (args.includes('--tighten')) {
    const [lowered, dropped] = store.tighten(counts, (_, n) => n > 0);
    if (lowered || dropped) console.log(`${label}: ${lowered} baseline(s) lowered, ${dropped} dropped`);
    setHint(tightenHint(name, lowered, dropped));
    return 0;
  }
  const baselines = store.load();
  const bad = [...findings].filter(([path]) => (!touched || touched.has(path)) && counts.get(path) > (baselines[path] ?? 0));
  setHint(verdictHint(name, bad.map(([path]) => path), touched ? 'the files this push changes' : 'the working tree'));
  if (!bad.length) return 0;
  console.error(`${label}:`);
  for (const [path, lines] of bad) {
    console.error(`  ${path} (${counts.get(path)}, baseline ${baselines[path] ?? 0})`);
    for (const line of lines) console.error(`      ${line}`);
  }
  console.error(`${fix} Do not raise the baseline.`);
  return 1;
}
