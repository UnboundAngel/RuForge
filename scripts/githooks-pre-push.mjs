/**
 * pre-push checks for RuForge remotes. Invoked by .githooks/pre-push.
 *
 * stdin lines: <local-ref> <local-sha> <remote-ref> <remote-sha>
 * argv: remote-name, remote-url
 */
import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import { exitWith, nestedEnv, setHint, useHints } from './agent-hint.mjs';
import { findGamesLeaks, readGamesPatterns } from './games-leak.mjs';
import { linuxRelevant } from './linux-check.mjs';
import { isUnder,readPrivateOnlyPaths, scheduledPrivatePathsForRef } from './scheduled-lib.mjs';

const SNAPSHOT_ONLY = 'public only takes snapshot commits, so push work to sync and let `RUFORGE_PUBLISH=1 node scripts/publish-snapshot.mjs` publish when Angel asks.';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_NORM = 'https://github.com/unboundangel/ruforge';
const ZERO = '0000000000000000000000000000000000000000';
const WEBSITE_CHECK = join('website', 'scripts', 'check.mjs');

/**
 * Which gates a push runs. `scopes` is a Set of 'app' | 'website', or null when the scope registry or the
 * changed paths are unavailable, which keeps every root gate on (the pre-split behavior).
 * Returns `{ root: [[script, ...args]], website: [args] | null, note }`; website is null when not routed.
 */
export function planChecks(scopes, rev, { websiteCheckExists = true, changed = null } = {}) {
  const cheap = [['file-size-check.mjs', ...rev], ['dup-check.mjs', ...rev], ['text-check.mjs', ...rev], ['lint-check.mjs', ...rev], ['complexity-check.mjs', ...rev], ['knip-check.mjs', ...rev]];
  // Platform contract is cheap and runs on every app push; the WSL compile is slow, so it goes last and only for Rust/Cargo changes.
  const withPlatform = () => [...cheap, ['platform-contract-check.mjs', ...rev], ...(!changed || linuxRelevant(changed) ? [['linux-check.mjs', ...rev]] : [])];
  if (!scopes) return { root: withPlatform(), website: null, note: 'scope registry unavailable, running every root gate' };
  const app = scopes.has('app');
  const website = scopes.has('website');
  if (website && !websiteCheckExists) {
    return { root: withPlatform(), website: null, note: `${WEBSITE_CHECK} missing, running every root gate` };
  }
  // Root gates run when the app is touched, or when nothing is classified (empty diff stays on the safe side).
  return { root: app || !website ? withPlatform() : [], website: website ? rev : null, note: '' };
}

function run(args) {
  return execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function normalizeGithub(url) {
  return String(url || '')
    .replace(/\.git$/i, '')
    .replace(/^git@github\.com:/i, 'https://github.com/')
    .replace(/^ssh:\/\/git@github\.com\//i, 'https://github.com/')
    .replace(/^https?:\/\/([^@]+@)?github\.com\//i, 'https://github.com/')
    .toLowerCase();
}

function commitHasPrivatePath(sha, paths) {
  const files = run(['ls-tree', '-r', '--name-only', sha]).split(/\r?\n/).filter(Boolean);
  return files.find((file) => isUnder(file, paths)) ?? null;
}

function commitGamesLeaks(sha) {
  const files = run(['ls-tree', '-r', '--name-only', sha]).split(/\r?\n/).filter(Boolean);
  return findGamesLeaks(files, readGamesPatterns());
}

function newCommits(localSha, remoteSha) {
  if (localSha === ZERO) return [];
  if (remoteSha === ZERO) {
    return run(['rev-list', localSha]).split(/\r?\n/).filter(Boolean);
  }
  try {
    return run(['rev-list', `${remoteSha}..${localSha}`]).split(/\r?\n/).filter(Boolean);
  } catch {
    return run(['rev-list', localSha]).split(/\r?\n/).filter(Boolean);
  }
}

async function loadScopesOf() {
  try {
    return (await import('./scopes.mjs')).scopesOf ?? null;
  } catch {
    return null;
  }
}

function changedForRange(base, sha) {
  try {
    return run(['diff', '--name-only', '-z', base, sha]).split('\0').filter(Boolean);
  } catch {
    return null;
  }
}

function runCheck(script, args, remoteName, label) {
  try {
    execFileSync('node', [join(root, script), ...args], {
      cwd: root,
      stdio: ['ignore', 'inherit', 'inherit'],
      env: nestedEnv(),
    });
  } catch {
    exitWith(1, `The push to ${remoteName} was stopped by ${label}; fix what it listed above in code (never raise a baseline), commit, and push again.`);
  }
}

async function main() {
  useHints();
  const remoteName = process.argv[2] || '';
  const remoteUrl = process.argv[3] || '';
  const isPublic = normalizeGithub(remoteUrl) === PUBLIC_NORM;
  const paths = readPrivateOnlyPaths();

  if (isPublic && process.env.RUFORGE_PUBLISH !== '1') {
    console.error(
      `blocked: push to public RuForge (${remoteName}) requires RUFORGE_PUBLISH=1\n` +
        'use: RUFORGE_PUBLISH=1 node scripts/publish-snapshot.mjs "<message>"',
    );
    exitWith(1, `The push to ${remoteName} was blocked and nothing reached it; ${SNAPSHOT_ONLY}`);
  }

  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  const updates = [];
  for await (const line of rl) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const [localRef, localSha, remoteRef, remoteSha] = trimmed.split(/\s+/);
    updates.push({ localRef, localSha, remoteRef, remoteSha });
  }

  for (const u of updates) {
    if (u.localSha === ZERO) continue;
    const commits = newCommits(u.localSha, u.remoteSha);
    for (const sha of commits) {
      const hit = commitHasPrivatePath(sha, paths);
      if (!hit) continue;
      if (isPublic) {
        console.error(
          `blocked: commit ${sha.slice(0, 7)} contains private-only path ${hit}\n` +
            'public only accepts snapshot commits from publish-snapshot.mjs',
        );
        exitWith(1, `The push to ${remoteName} was blocked because commit ${sha.slice(0, 7)} carries the private path ${hit}; ${SNAPSHOT_ONLY}`);
      }
    }
  }

  if (!isPublic) {
    const scopesOf = await loadScopesOf();
    const websiteCheckExists = existsSync(join(root, WEBSITE_CHECK));
    for (const u of updates) {
      if (u.localSha === ZERO) continue;
      let base = u.remoteSha;
      if (base === ZERO) {
        try {
          base = run(['merge-base', u.localSha, 'sync/main']);
        } catch {
          continue;
        }
      }
      const rev = ['--rev', u.localSha, '--since', base];
      const changed = changedForRange(base, u.localSha);
      const plan = planChecks(scopesOf && changed ? scopesOf(changed) : null, rev, { websiteCheckExists, changed });
      if (plan.note) console.error(`pre-push: ${plan.note}`);
      // knip reads the whole tree: the export a change orphans sits in a file it never touched.
      for (const [check, ...args] of plan.root) {
        runCheck(join('scripts', check), args, remoteName, check.replace('.mjs', ''));
      }
      if (plan.website) runCheck(WEBSITE_CHECK, plan.website, remoteName, 'the website check');
    }
    setHint(`pre-push checks passed for ${remoteName}; the push goes ahead.`);
    // Warn only: a leak on sync is harmless until publish-snapshot, which hard-fails on it.
    try {
      execFileSync('node', [join(root, 'scripts/scheduled.mjs'), 'check'], {
        cwd: root,
        stdio: ['ignore', 'ignore', 'inherit'],
        env: nestedEnv(),
      });
    } catch {
      console.error('warning: scheduled.mjs check failed (above); publish-snapshot will refuse until fixed');
      setHint(`pre-push checks passed for ${remoteName} and the push goes ahead, but fix the scheduled.mjs warning above before the next publish-snapshot.`);
    }
  }

  if (isPublic) {
    for (const u of updates) {
      if (u.localSha === ZERO) continue;
      const hit = commitHasPrivatePath(u.localSha, [...paths, ...scheduledPrivatePathsForRef(u.localSha)]);
      if (hit) {
        console.error(
          `blocked: tip ${u.localSha.slice(0, 7)} still has private-only path ${hit}`,
        );
        exitWith(1, `The push to ${remoteName} was blocked because its tip still holds the private path ${hit}; ${SNAPSHOT_ONLY}`);
      }
      const leaks = commitGamesLeaks(u.localSha);
      if (leaks.length) {
        console.error(
          `blocked: tip ${u.localSha.slice(0, 7)} still has Games paths (use publish-snapshot.mjs):\n` +
            leaks
              .slice(0, 40)
              .map((p) => `  ${p}`)
              .join('\n'),
        );
        exitWith(1, `The push to ${remoteName} was blocked because its tip still holds ${leaks.length} private Games path(s); ${SNAPSHOT_ONLY}`);
      }
    }
    setHint(`The snapshot tip passed the public guards; the push to ${remoteName} goes ahead.`);
  }

  process.exit(0);
}

// Compared by real path so a case or symlink difference in how git invoked the hook can never skip the gates.
const realKey = (p) => {
  const r = realpathSync.native(p);
  return process.platform === 'win32' ? r.toLowerCase() : r;
};
if (process.argv[1] && realKey(fileURLToPath(import.meta.url)) === realKey(process.argv[1])) await main();
