#!/usr/bin/env node
/**
 * Line rules from root AGENTS.md that a regex can check, with a shrink-only baseline per file.
 *
 *   node scripts/text-check.mjs                               working tree
 *   node scripts/text-check.mjs --rev <sha> --since <base>    files changed since base (pre-push)
 *   node scripts/text-check.mjs --seed | --tighten
 */
import { useHints } from './agent-hint.mjs';
import { revArgs, revTexts, touchedBetween, workingTreeTexts } from './baseline-lib.mjs';
import { gate } from './findings-gate.mjs';

useHints();

const TEXT = /\.(tsx?|jsx?|mjs|cjs|rs|css|astro|md|mdc|json|jsonl|html|txt|toml|ya?ml)$/;
const SKIPPED = /^imports\/|^website\/|package-lock\.json$|Cargo\.lock$|^scripts\/(text-check|.*-baseline.*)\./;
const APP_TS = /^(src|src-tauri\/companion-web-src)\/.*\.tsx?$/;

const RULES = [
  { id: 'emdash', applies: () => true, re: /—/, say: 'emdash (use a comma, colon or new sentence)' },
  {
    id: 'path-eq',
    applies: (p) => APP_TS.test(p) && !/\.test\.tsx?$/.test(p),
    re: /\.path\s*[!=]==\s*[A-Za-z_][\w?.]*\.path\b/,
    say: 'paths compared with === (use mediaPathsMatch / mediaPathKey from src/lib/mediaPathMatch.ts)',
  },
];

const keep = (p) => TEXT.test(p) && !SKIPPED.test(p);
const args = process.argv.slice(2);
const { rev, since } = revArgs(args);
const touched = rev && since ? touchedBetween(since, rev) : null;
const texts = rev ? revTexts(rev, (p) => keep(p) && (!touched || touched.has(p))) : workingTreeTexts(keep);

const findings = new Map();
for (const [path, text] of texts) {
  const rules = RULES.filter((r) => r.applies(path));
  if (!rules.length) continue;
  const lines = [];
  text.split('\n').forEach((line, i) => {
    for (const r of rules) if (r.re.test(line)) lines.push(`${i + 1}: ${r.say}`);
  });
  if (lines.length) findings.set(path, lines);
}

process.exit(
  gate({
    label: 'text-check',
    baseline: 'text-baseline.json',
    findings,
    args,
    touched,
    fix: 'Rewrite the line.',
  }),
);
