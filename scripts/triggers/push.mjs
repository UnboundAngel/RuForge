#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import {
  ensureRemotes,
  currentBranch,
  shortHash,
  run,
  root,
  syncFetch,
} from './lib.mjs';
import { deriveCommitMessage, parseNumstat } from './commit-message.mjs';
import { gateStaged, stagedChangeLines } from './change-gate.mjs';
import { publishUpcoming, refreshUpcoming } from './publish-upcoming.mjs';

function commitMessageFromDiff(trailer) {
  const numstat = parseNumstat(run(['diff', '--cached', '--numstat']));
  if (!numstat.length) return null;
  const args = process.argv.slice(2);
  if (args[0] === '-m' || args[0] === '--message') args.shift();
  const forced = process.env.RUFORGE_COMMIT_MSG || args.join(' ').trim();
  let stat = '';
  try {
    stat = run(['diff', '--cached', '--stat']);
  } catch {
    // the subject still stands without a stat
  }
  const msg = forced || deriveCommitMessage({ numstat, lines: stagedChangeLines(), stat });
  return trailer ? `${msg}\n\n${trailer}` : msg;
}

ensureRemotes();
const branch = currentBranch();
if (!branch) {
  console.error('detached HEAD; checkout a branch first');
  process.exit(1);
}

// Shrunk files lock in their new size so the baseline only ever goes down.
for (const check of ['file-size-check.mjs', 'dup-check.mjs', 'text-check.mjs', 'knip-check.mjs', 'lint-check.mjs', 'complexity-check.mjs']) {
  execFileSync('node', [`scripts/${check}`, '--tighten'], { cwd: root, stdio: 'inherit' });
}
refreshUpcoming();
run(['add', '-A']);
const gate = gateStaged({
  none: process.env.RUFORGE_CHANGELOG_NONE || '',
  fixShipped: process.env.RUFORGE_FIX_SHIPPED === '1',
});
if (!gate.ok && process.env.RUFORGE_WIP !== '1') {
  console.error(`\nnot committed:\n${gate.message}`);
  process.exit(1);
}
const msg = commitMessageFromDiff(gate.trailer);
if (msg) {
  execFileSync('git', ['commit', '-m', msg], { cwd: root, stdio: 'inherit' });
} else {
  console.log('nothing to commit; continuing to push');
}

const fetched = syncFetch();
if (!fetched) {
  console.error('sync fetch failed; stop and report (do not push public)');
  process.exit(1);
}

const remoteBranch = `sync/${branch}`;
try {
  run(['rev-parse', '--verify', remoteBranch]);
  const behind = Number(run(['rev-list', '--count', `HEAD..${remoteBranch}`]) || '0');
  if (behind > 0) {
    try {
      execFileSync('git', ['rebase', remoteBranch], { cwd: root, stdio: 'inherit' });
    } catch {
      console.error('rebase conflict; stop and report; never force-push');
      process.exit(1);
    }
  }
} catch {
  // no remote branch yet
}

try {
  execFileSync('git', ['push', '-u', 'sync', branch], { cwd: root, stdio: 'inherit' });
} catch (err) {
  console.error('sync push failed; stop and report; do not try public');
  process.exit(1);
}

console.log(`pushed ${branch} @ ${shortHash()}`);
if (branch === 'main') publishUpcoming();

// Other machines and cloud agents start from sync/main, so a branch push alone leaves them behind.
if (branch !== 'main') {
  let fastForwards = false;
  try {
    run(['merge-base', '--is-ancestor', 'sync/main', 'HEAD']);
    fastForwards = true;
  } catch {
    fastForwards = false;
  }
  if (fastForwards) {
    try {
      execFileSync('git', ['push', 'sync', 'HEAD:main'], { cwd: root, stdio: 'inherit' });
      console.log(`sync/main -> ${shortHash()}`);
    } catch {
      console.error('sync main push failed; branch is pushed, main did not move; stop and report');
      process.exit(1);
    }
  } else {
    const bar = '!'.repeat(64);
    console.error(
      `\n${bar}\nWARNING: sync/main DID NOT MOVE.\n` +
        `${branch} does not fast-forward sync/main (main has commits this branch lacks).\n` +
        `Only ${branch} was pushed. Merge or rebase onto sync/main, then push main yourself.\n${bar}\n`,
    );
  }
}
