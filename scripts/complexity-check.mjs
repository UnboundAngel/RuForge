#!/usr/bin/env node
/**
 * Complexity limits (COMPLEXITY in eslint.config.mjs) with a shrink-only baseline per file. A file's
 * count is the points over each limit summed, not the number of offenders, so making an already
 * complex function worse fails just like adding a new one.
 *
 *   node scripts/complexity-check.mjs                               every linted file
 *   node scripts/complexity-check.mjs --rev <sha> --since <base>    only files changed since base (pre-push)
 *   node scripts/complexity-check.mjs --seed | --tighten
 */
import { COMPLEXITY } from '../eslint.config.mjs';
import { exitWith, useHints } from './agent-hint.mjs';
import { NO_LINTED_FILES, eslintFindings } from './eslint-run.mjs';
import { gate } from './findings-gate.mjs';

useHints();

// "from 40 to the 15 allowed" (sonarjs) or "(6). Maximum allowed is 4" (core max-* rules).
const SCORE = [/from (\d+) to the (\d+) allowed/, /\((\d+)\)\. Maximum allowed is (\d+)/];

function overBy(message) {
  for (const re of SCORE) {
    const m = re.exec(message);
    if (m) return Math.max(1, Number(m[1]) - Number(m[2]));
  }
  return 1;
}

const args = process.argv.slice(2);
const run = await eslintFindings(args, (ruleId) => ruleId in COMPLEXITY);
if (!run) exitWith(0, NO_LINTED_FILES);

const findings = new Map(
  [...run.messages].map(([path, msgs]) => [
    path,
    msgs.map((m) => `${m.line}:${m.column} ${m.ruleId ?? 'parse'} +${m.ruleId ? overBy(m.message) : 1}: ${m.message.split(/\.\s/)[0]}`),
  ]),
);

process.exit(
  gate({
    label: 'complexity-check',
    baseline: 'complexity-baseline.json',
    findings,
    args,
    touched: run.touched,
    weigh: (line) => Number(/ \+(\d+):/.exec(line)?.[1] ?? 1),
    fix: 'Flatten it: return early, split the function by job, move branches into a lookup table or a named helper. Do not just move the same nesting into a wrapper.',
  }),
);
