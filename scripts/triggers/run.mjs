#!/usr/bin/env node
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { loadRegistry, matchTrigger, root, normalizeUtterance } from './lib.mjs';

const argv = process.argv.slice(2);
const env = { ...process.env };
function takeFlag(names, envKey, hasValue = true) {
  const at = argv.findIndex((a) => names.includes(a));
  if (at < 0) return;
  const value = hasValue ? (argv[at + 1] || '').trim() : '1';
  argv.splice(at, hasValue ? 2 : 1);
  if (value) env[envKey] = value;
}
takeFlag(['-m', '--message'], 'RUFORGE_COMMIT_MSG');
takeFlag(['--none'], 'RUFORGE_CHANGELOG_NONE');
takeFlag(['--fix-shipped'], 'RUFORGE_FIX_SHIPPED', false);

const utterance = argv.join(' ').trim();
if (!utterance) {
  console.error(
    'usage: node scripts/triggers/run.mjs "<utterance>" [-m "<commit message>"] [--none "<why users notice nothing>"] [--fix-shipped]',
  );
  process.exit(1);
}

const reg = loadRegistry();
const trigger = matchTrigger(utterance, reg);
if (!trigger) {
  console.error(`no trigger matched: ${normalizeUtterance(utterance)}`);
  process.exit(2);
}

// Special parse for add trigger: <phrase> -> <behavior>
if (trigger.id === 'add-trigger') {
  const m = utterance.match(/add\s+trigger:\s*(.+)$/i);
  const args = m ? [m[1]] : process.argv.slice(2);
  execFileSync(process.execPath, [join(root, trigger.script), ...args], {
    cwd: root,
    stdio: 'inherit',
  });
  process.exit(0);
}

console.log(`matched ${trigger.id} (${trigger.script})`);
execFileSync(process.execPath, [join(root, trigger.script)], {
  cwd: root,
  stdio: 'inherit',
  env,
});
