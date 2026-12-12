/**
 * Shrink-only gate shared by knip-check, lint-check, complexity-check and text-check: each finding is
 * one line under a file, and a file may not hold more findings (or, with `weigh`, more summed weight)
 * than its baseline in scripts/<name>.
 *
 *   --seed       write today's counts as the baseline (adoption only)
 *   --tighten    lower baselines to current counts
 */
import { baselineStore } from './baseline-lib.mjs';

/** `findings` maps repo path to finding lines; `touched` limits the check to those paths when set. */
export function gate({ label, baseline, findings, args, touched = null, fix, weigh = () => 1 }) {
  const store = baselineStore(baseline);
  const counts = new Map([...findings].map(([path, lines]) => [path, lines.reduce((sum, line) => sum + weigh(line), 0)]));
  if (touched && (args.includes('--seed') || args.includes('--tighten'))) {
    console.error(`${label}: --seed and --tighten need a full scan, not --rev/--since`);
    return 1;
  }
  if (args.includes('--seed')) {
    store.seed(counts);
    return 0;
  }
  if (args.includes('--tighten')) {
    const [lowered, dropped] = store.tighten(counts, (_, n) => n > 0);
    if (lowered || dropped) console.log(`${label}: ${lowered} baseline(s) lowered, ${dropped} dropped`);
    return 0;
  }
  const baselines = store.load();
  const bad = [...findings].filter(([path]) => (!touched || touched.has(path)) && counts.get(path) > (baselines[path] ?? 0));
  if (!bad.length) return 0;
  console.error(`${label}:`);
  for (const [path, lines] of bad) {
    console.error(`  ${path} (${counts.get(path)}, baseline ${baselines[path] ?? 0})`);
    for (const line of lines) console.error(`      ${line}`);
  }
  console.error(`${fix} Do not raise the baseline.`);
  return 1;
}
