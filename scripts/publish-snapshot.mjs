#!/usr/bin/env node
/**
 * Publish a snapshot of sync/main onto public/main without sharing history.
 *
 * Builds a commit with a temporary GIT_INDEX_FILE only:
 *   read-tree sync/main → rm private-only paths → write-tree →
 *   commit-tree (parent: public/main).
 * Does not touch the working tree, HEAD, or the real index.
 *
 * --only <path> publishes one directory or file between releases: starts from
 * the public/main tree and swaps in only <path> from sync/main, so unreleased
 * app code and tooling outside <path> stay private.
 *
 * Usage:
 *   node scripts/publish-snapshot.mjs --dry-run
 *   node scripts/publish-snapshot.mjs "Release: v0.5.0"
 *   RUFORGE_PUBLISH=1 node scripts/publish-snapshot.mjs "Release: v0.5.0"
 *   node scripts/publish-snapshot.mjs --only website --dry-run
 *   RUFORGE_PUBLISH=1 node scripts/publish-snapshot.mjs --only website "Website: roadmap and features pass"
 *   RUFORGE_PUBLISH=1 node scripts/publish-snapshot.mjs --only README.md "README: install and credits"
 *
 * --ref <branch> snapshots sync/<branch> instead of sync/main, so a held release
 * branch can ship while main already carries the next version:
 *   RUFORGE_PUBLISH=1 node scripts/publish-snapshot.mjs --ref release/0.9.0 "Release: v0.9.0"
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exitWith, failWith, nestedEnv, setHint, useHints } from './agent-hint.mjs';
import { findGamesLeaks, pathMatchesGames, readGamesPatterns } from './games-leak.mjs';
import { findContentLeaks, leakTerms, readFeaturesFromTree, scheduledPrivatePathsForRef } from './scheduled-lib.mjs';

useHints();
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const NOT_PUBLISHED = 'Nothing was published';
const listPath = join(root, 'scripts/private-only-paths.txt');
const PUBLIC_REF = 'public/main';
const refArgAt = process.argv.indexOf('--ref');
const SYNC_REF = `sync/${refArgAt >= 0 ? process.argv[refArgAt + 1] || '' : 'main'}`;

function run(args, opts = {}) {
  return execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...opts,
  }).trim();
}

function readPathList(file) {
  return readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.replace(/#.*$/, '').trim())
    .filter(Boolean);
}

function privatePaths() {
  return readPathList(listPath);
}

function reportLeaks(leaks, label) {
  console.error(`abort: Games paths would publish${label ? ` (${label})` : ''}. Leaks:`);
  const show = leaks.slice(0, 80);
  for (const p of show) console.error(`  ${p}`);
  if (leaks.length > show.length) {
    console.error(`  ... and ${leaks.length - show.length} more`);
  }
  exitWith(1, `${NOT_PUBLISHED}: ${leaks.length} Games path(s) above would have leaked; add them to scripts/private-only-paths.txt or scripts/games-paths.txt as fits, then dry-run again.`);
}

/** Full tree after private-only removal must not contain Games. */
function assertNoGamesLeak(treeSha) {
  const patterns = readGamesPatterns();
  const files = run(['ls-tree', '-r', '--name-only', treeSha])
    .split(/\r?\n/)
    .filter(Boolean);
  const leaks = findGamesLeaks(files, patterns);
  if (leaks.length) reportLeaks(leaks);
}

/** Unreleased scheduled features: folders are dropped above; their names must not ride along elsewhere. */
function assertNoScheduledLeak(treeSha) {
  const leaks = findContentLeaks(treeSha, leakTerms(readFeaturesFromTree(SYNC_REF)));
  if (!leaks.length) return;
  console.error('abort: files name an unreleased scheduled feature (docs/agents/SCHEDULED.md):');
  for (const p of leaks.slice(0, 80)) console.error(`  ${p}`);
  exitWith(1, `${NOT_PUBLISHED}: ${leaks.length} file(s) above name an unreleased scheduled feature; move that text into its private folder (run \`node scripts/scheduled.mjs check\`), then dry-run again.`);
}

/**
 * `--only` also runs the guard: the only path, and for a directory every file under it
 * from sync/main (case-insensitive; stub excluded).
 */
function assertOnlyPathNotGames(onlyPath) {
  const patterns = readGamesPatterns();
  const norm = onlyPath.replace(/\\/g, '/');
  if (pathMatchesGames(norm, patterns)) {
    reportLeaks([norm], `--only ${norm}`);
  }
  let type;
  try {
    type = run(['cat-file', '-t', `${SYNC_REF}:${norm}`]);
  } catch {
    return;
  }
  if (type !== 'tree') return;
  const files = run(['ls-tree', '-r', '--name-only', `${SYNC_REF}:${norm}`])
    .split(/\r?\n/)
    .filter(Boolean)
    .map((f) => `${norm}/${f}`);
  const leaks = findGamesLeaks(files, patterns);
  if (leaks.length) reportLeaks(leaks, `--only ${norm}/`);
}

/** A failed ping must not fail a publish that already reached public. */
function pingIndexNow() {
  try {
    execFileSync(process.execPath, [join(root, 'scripts/indexnow.mjs'), '--build'], { stdio: 'inherit', env: nestedEnv() });
  } catch {
    console.error('indexnow ping failed; the site is published. Retry: node scripts/indexnow.mjs');
    setHint('Published to public main, but the IndexNow ping failed; once the deploy is live, retry `node scripts/indexnow.mjs`.');
  }
}

function pushPublic(commit) {
  try {
    run(['push', 'public', `${commit}:refs/heads/main`]);
    return true;
  } catch (err) {
    console.error(String(err?.stderr || err?.message || err).trim());
    setHint(`The snapshot ${commit.slice(0, 7)} was built but the push to public failed (see above), so nothing is live; stop and report it to Angel.`);
    return false;
  }
}

function usage(code = 1) {
  console.error(`Usage:
  node scripts/publish-snapshot.mjs --dry-run
  node scripts/publish-snapshot.mjs "<commit message>"
  RUFORGE_PUBLISH=1 node scripts/publish-snapshot.mjs "<commit message>"
  node scripts/publish-snapshot.mjs --only <dir-or-file> [--dry-run] "<commit message>"
  node scripts/publish-snapshot.mjs --ref <sync-branch> [--dry-run] "<commit message>"`);
  exitWith(code, `${NOT_PUBLISHED}; rerun with --dry-run first, or with a commit message (and RUFORGE_PUBLISH=1) once Angel asked to publish.`);
}

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const onlyAt = argv.indexOf('--only');
const only = onlyAt >= 0 ? (argv[onlyAt + 1] || '').replace(/[\\/]+$/, '') : '';
if (onlyAt >= 0 && (!only || only.startsWith('-'))) usage(1);
const refAt = argv.indexOf('--ref');
if (refAt >= 0 && (!argv[refAt + 1] || argv[refAt + 1].startsWith('-'))) usage(1);
const flagValueAt = new Set([onlyAt, refAt].filter((i) => i >= 0).flatMap((i) => [i, i + 1]));
const message = argv
  .filter((a, i) => a !== '--dry-run' && !flagValueAt.has(i))
  .join(' ')
  .trim();
if (!dryRun && !message) usage(1);

try {
  run(['rev-parse', '--verify', SYNC_REF]);
  run(['rev-parse', '--verify', PUBLIC_REF]);
} catch {
  failWith(
    `need ${SYNC_REF} and ${PUBLIC_REF} (fetch both remotes first)`,
    `${NOT_PUBLISHED}; run \`git fetch sync\` and \`git fetch public\` (or \`node scripts/setup-git-remotes.mjs\` if a remote is missing), then rerun.`,
  );
}

const paths = privatePaths();
if (!paths.length) {
  failWith('private-only path list is empty', `${NOT_PUBLISHED} because scripts/private-only-paths.txt lists no paths, which would publish everything; restore that file and rerun.`);
}

if (only) {
  assertOnlyPathNotGames(only);
}

const tmp = mkdtempSync(join(tmpdir(), 'ruforge-snap-'));
const indexFile = join(tmp, 'index');
const env = { ...process.env, GIT_INDEX_FILE: indexFile };

try {
  if (only) {
    run(['rev-parse', '--verify', `${SYNC_REF}:${only}`]);
    run(['read-tree', PUBLIC_REF], { env });
    run(['rm', '-r', '-f', '--cached', '--ignore-unmatch', '--quiet', '--', only], { env });
    if (run(['cat-file', '-t', `${SYNC_REF}:${only}`]) === 'blob') {
      const [mode, , sha] = run(['ls-tree', SYNC_REF, '--', only]).split(/\s+/);
      run(['update-index', '--add', '--cacheinfo', `${mode},${sha},${only}`], { env });
    } else {
      run(['read-tree', `--prefix=${only}/`, `${SYNC_REF}:${only}`], { env });
    }
  } else {
    run(['read-tree', SYNC_REF], { env });
  }
  for (const p of [...paths, ...scheduledPrivatePathsForRef(SYNC_REF)]) {
    // -f: in --only mode the temp index starts from public, whose copy can differ from both HEAD and disk.
    run(['rm', '-r', '-f', '--cached', '--ignore-unmatch', '--', p], { env });
  }
  const tree = run(['write-tree'], { env });
  assertNoGamesLeak(tree);
  assertNoScheduledLeak(tree);
  const publicTree = run(['rev-parse', `${PUBLIC_REF}^{tree}`]);
  if (tree === publicTree) {
    console.error('abort: snapshot tree equals public/main (nothing to publish)');
    exitWith(1, `${NOT_PUBLISHED} because public/main already matches ${SYNC_REF}${only ? ` for ${only}` : ''}; push the work to sync first if you expected changes.`);
  }

  const diff = run(['diff', '--name-status', PUBLIC_REF, tree]);
  if (dryRun) {
    console.log(`dry-run: would publish tree ${tree} onto ${PUBLIC_REF}${only ? ` (only ${only})` : ''}`);
    console.log(diff || '(no name-status output)');
    const count = diff ? diff.split('\n').length : 0;
    exitWith(0, `Dry run only: ${count} path(s) above would change on public; publish with RUFORGE_PUBLISH=1 and a message only after Angel says yes.`);
  }

  const parent = run(['rev-parse', PUBLIC_REF]);
  const commit = run(['commit-tree', tree, '-p', parent, '-m', message]);

  console.log(`snapshot ${commit}`);
  console.log(diff);

  if (process.env.RUFORGE_PUBLISH !== '1') {
    console.log('not pushed (set RUFORGE_PUBLISH=1 to push to public main)');
    exitWith(0, `Built snapshot ${commit.slice(0, 7)} but did not push it; set RUFORGE_PUBLISH=1 only when Angel asked to publish.`);
  }

  if (pushPublic(commit)) {
    console.log('pushed to public main');
    setHint(`Published snapshot ${commit.slice(0, 7)} to public main${only ? ` (only ${only})` : ''}; the site deploys within minutes, and \`node scripts/verify-website-release.mjs\` checks a release.`);
    if (!only || only === 'website') pingIndexNow();
  } else {
    process.exitCode = 1;
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
