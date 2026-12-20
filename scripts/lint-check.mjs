#!/usr/bin/env node
/**
 * ESLint (rules in eslint.config.mjs, minus COMPLEXITY) with a shrink-only baseline per file.
 *
 *   node scripts/lint-check.mjs                               every linted file
 *   node scripts/lint-check.mjs --rev <sha> --since <base>    only files changed since base (pre-push)
 *   node scripts/lint-check.mjs --seed | --tighten
 *
 * Lints the working tree, so in pre-push it reads what is on disk for the files the push changes.
 */
import { COMPLEXITY } from '../eslint.config.mjs';
import { exitWith, useHints } from './agent-hint.mjs';
import { NO_LINTED_FILES, eslintFindings } from './eslint-run.mjs';
import { gate } from './findings-gate.mjs';

useHints();
const args = process.argv.slice(2);
const run = await eslintFindings(args, (ruleId) => !(ruleId in COMPLEXITY));
if (!run) exitWith(0, NO_LINTED_FILES);

const findings = new Map(
  [...run.messages].map(([path, msgs]) => [path, msgs.map((m) => `${m.line}:${m.column} ${m.ruleId ?? 'parse'}: ${m.message.split(/\.\s/)[0]}`)]),
);

process.exit(
  gate({
    label: 'lint-check',
    baseline: 'lint-baseline.json',
    findings,
    args,
    touched: run.touched,
    fix: 'Await or handle the promise (`void` only when ignoring it is the point); fix hook deps instead of disabling the rule.',
  }),
);
