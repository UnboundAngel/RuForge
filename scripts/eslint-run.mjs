/**
 * Shared ESLint pass for lint-check and complexity-check: lints every target, or with --rev/--since only
 * the linted files a push changes, keeping the rules `keep` accepts.
 */
import { existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { ESLint } from 'eslint';
import { root, revArgs, touchedBetween } from './baseline-lib.mjs';

const TARGETS = ['src/**/*.{ts,tsx}', 'src-tauri/companion-web-src/**/*.{ts,tsx}', 'tests/**/*.{ts,tsx}'];
const LINTED = /^(src|src-tauri\/companion-web-src|tests)\/.*\.tsx?$/;

export const NO_LINTED_FILES = 'This push changes no linted TypeScript under src/ or companion-web-src/, so there was nothing to lint; nothing to fix.';

/** Returns null when a --rev/--since run touched no linted file; else repo path to that file's messages. */
export async function eslintFindings(args, keep) {
  const { rev, since } = revArgs(args);
  const touched = rev && since ? touchedBetween(since, rev) : null;
  const files = touched ? [...touched].filter((p) => LINTED.test(p) && !p.endsWith('.d.ts') && existsSync(join(root, p))) : TARGETS;
  if (touched && !files.length) return null;

  const eslint = new ESLint({ cwd: root, errorOnUnmatchedPattern: false, ruleFilter: ({ ruleId }) => keep(ruleId) });
  const messages = new Map();
  for (const result of await eslint.lintFiles(files)) {
    if (!result.messages.length) continue;
    messages.set(relative(root, result.filePath).split(sep).join('/'), result.messages);
  }
  return { messages, touched };
}
