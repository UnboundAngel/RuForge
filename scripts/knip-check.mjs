#!/usr/bin/env node
/**
 * Dead code check (knip, config in knip.json): unused files, exports, types and dependencies.
 * Runs on the working tree and over every file, because the export a change orphans sits in a file
 * the change never touched.
 *
 *   node scripts/knip-check.mjs [--seed | --tighten]
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { root } from './baseline-lib.mjs';
import { gate } from './findings-gate.mjs';

// The public snapshot strips private-only paths (scripts/triggers/, unreleased scheduled features),
// so exports only that code imports look dead there while the baseline is counted on the full private
// tree. scripts/triggers/ is never published, so its absence marks a snapshot.
if (!existsSync(join(root, 'scripts', 'triggers'))) {
  console.log('knip-check: skipped, scripts/triggers/ is not in this tree (public snapshot)');
  process.exit(0);
}

const KINDS = {
  files: 'unused file',
  dependencies: 'unused dependency',
  devDependencies: 'unused devDependency',
  optionalPeerDependencies: 'unused optional peer',
  unlisted: 'not in package.json',
  binaries: 'binary not in package.json',
  unresolved: 'unresolved import',
  exports: 'unused export',
  nsExports: 'unused export',
  types: 'unused type',
  nsTypes: 'unused type',
  enumMembers: 'unused enum member',
  duplicates: 'exported twice',
};

const out = execFileSync('node', [join(root, 'node_modules', 'knip', 'bin', 'knip.js'), '--reporter', 'json', '--no-exit-code', '--no-progress'], {
  cwd: root,
  encoding: 'utf8',
  maxBuffer: 1 << 26,
});

const findings = new Map();
for (const issue of JSON.parse(out).issues) {
  const lines = [];
  for (const [kind, label] of Object.entries(KINDS)) {
    for (const item of issue[kind] ?? []) {
      const name = Array.isArray(item) ? item.map((i) => i.name).join(' = ') : item.name;
      lines.push(`${label}: ${name}${item.line ? ` (line ${item.line})` : ''}`);
    }
  }
  if (lines.length) findings.set(issue.file, lines);
}

process.exit(
  gate({
    label: 'knip-check: dead code',
    baseline: 'knip-baseline.json',
    findings,
    args: process.argv.slice(2),
    fix: 'Delete it, or drop the `export` if only its own file uses it. Remove unused packages.',
  }),
);
