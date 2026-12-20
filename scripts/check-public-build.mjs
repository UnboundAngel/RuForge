#!/usr/bin/env node
/**
 * Prove the public snapshot tree typechecks without Games / private-only paths.
 *
 * Builds the would-be snapshot (sync/main tree minus private-only-paths.txt) into a
 * temporary git worktree under the OS temp dir, runs `npx tsc --noEmit -p .` and
 * `cargo check` there, then removes the worktree.
 *
 * Also checks the Linux entries in updater.json (file names, tag, sha256 format) when present, and
 * fails when public/main:updater.json has Linux entries the new one drops.
 * Warns when a tool download URL in website/public/tools-v2.json is not on our own GitHub releases (becomes a failure at v1.0).
 * RUFORGE_PUBLIC_BUILD=1 (what scripts/build-linux.sh sets) passes through to cargo as is; run on
 * Linux or WSL to check the tree against the Linux dependency set.
 *
 * Usage:
 *   node scripts/check-public-build.mjs
 */
import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exitWith, failWith, setHint, useHints } from './agent-hint.mjs';
import { droppedLinuxPlatforms, linuxContractProblems } from './linux-release-contract.mjs';
import { readPrivateOnlyPaths } from './scheduled-lib.mjs';

useHints();
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
function run(args, opts = {}) {
  return execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...opts,
  }).trim();
}

// Cheap first: a malformed Linux entry would fail the release long after the build passed.
const nextUpdater = JSON.parse(readFileSync(join(root, 'updater.json'), 'utf8'));
const linuxProblems = linuxContractProblems(nextUpdater);
if (linuxProblems.length) {
  for (const p of linuxProblems) console.error(`check-public-build: ${p}`);
  failWith('updater.json Linux entries break the release contract', 'Fix the Linux entries in updater.json (names RuForge_<version>_amd64.AppImage / .deb under the v<version> tag; rerun node scripts/linux-updater-entry.mjs), then rerun `node scripts/check-public-build.mjs`.');
}

// public/main is what both updater endpoints serve, so it stands in for the live updater.json.
let liveUpdater = null;
try {
  liveUpdater = JSON.parse(run(['show', 'public/main:updater.json']));
} catch {
  console.warn('check-public-build: warning, no public/main:updater.json to compare Linux entries against (run git fetch public); skipped.');
}
const droppedLinux = liveUpdater ? droppedLinuxPlatforms(liveUpdater, nextUpdater) : [];
if (droppedLinux.length) {
  failWith(
    `updater.json drops ${droppedLinux.join(', ')} that the live release has`,
    'Linux users would stop getting updates; build Linux too (scripts/build-linux-docker.sh --signed or scripts/build-linux-wsl.ps1 -Signed), run node scripts/linux-updater-entry.mjs, then rerun `node scripts/check-public-build.mjs`.',
  );
}

// BtbN prunes old autobuild tags, so a pinned third-party URL goes dead without any change here.
const OWN_RELEASES = 'https://github.com/UnboundAngel/RuForge/releases/download/';
function toolUrls(node, found = []) {
  for (const [key, value] of Object.entries(node ?? {})) {
    if (key === 'url' && typeof value === 'string') found.push(value);
    else if (value && typeof value === 'object') toolUrls(value, found);
  }
  return found;
}
const foreignTools = toolUrls(JSON.parse(readFileSync(join(root, 'website', 'public', 'tools-v2.json'), 'utf8'))).filter(
  (u) => !u.toLowerCase().startsWith(OWN_RELEASES.toLowerCase()),
);
if (foreignTools.length) {
  // Linux ships with v1.0, so until then this only warns and does not block Windows releases.
  // TODO(v1.0): turn this back into failWith(...) once every Linux and Windows URL is mirrored.
  for (const u of foreignTools) console.warn(`check-public-build: warning, tool download not on our own release host: ${u}`);
  console.warn('Before v1.0: run `node scripts/mirror-linux-ffmpeg.mjs --upload` (needs gh auth) and commit website/public/tools-v2.json.');
}

const paths = readPrivateOnlyPaths();
if (!paths.length) {
  failWith('private-only path list is empty', 'Nothing was checked because scripts/private-only-paths.txt lists no paths; restore that file and rerun.');
}

const tmp = mkdtempSync(join(tmpdir(), 'ruforge-public-build-'));
const indexFile = join(tmp, 'index');
const work = join(tmp, 'tree');
const env = { ...process.env, GIT_INDEX_FILE: indexFile };

let worktreeAdded = false;

try {
  // Working tree + index (so uncommitted isolation work is included), then strip private-only.
  run(['read-tree', 'HEAD'], { env });
  run(['add', '-A', '--', '.'], { env });
  for (const p of paths) {
    run(['rm', '-r', '--cached', '--ignore-unmatch', '--', p], { env });
  }
  const tree = run(['write-tree'], { env });
  const commit = run(['commit-tree', tree, '-m', 'check-public-build ephemeral']);
  run(['worktree', 'add', '--detach', work, commit]);
  worktreeAdded = true;

  // Reuse host installs; the ephemeral tree has no node_modules / cargo cache of its own.
  const linkType = process.platform === 'win32' ? 'junction' : 'dir';
  const nm = join(root, 'node_modules');
  if (existsSync(nm) && !existsSync(join(work, 'node_modules'))) {
    symlinkSync(nm, join(work, 'node_modules'), linkType);
  }
  console.log(`public-build worktree ${work} (tree ${tree.slice(0, 12)})`);

  const tsc = spawnSync('npx', ['tsc', '--noEmit', '-p', '.'], {
    cwd: work,
    encoding: 'utf8',
    shell: true,
  });
  process.stdout.write(tsc.stdout || '');
  process.stderr.write(tsc.stderr || '');
  if (tsc.status !== 0) {
    console.error('check-public-build: tsc failed');
    exitWith(
      tsc.status ?? 1,
      'The public snapshot does not typecheck (errors above): public code is importing something under a private-only path, so move it or route it through a stub, then rerun `node scripts/check-public-build.mjs`.',
    );
  }

  const cargoEnv = {
    ...process.env,
    CARGO_TARGET_DIR: join(root, 'src-tauri', 'target'),
  };
  const cargo = spawnSync('cargo', ['check', '--tests'], {
    cwd: join(work, 'src-tauri'),
    encoding: 'utf8',
    env: cargoEnv,
  });
  process.stdout.write(cargo.stdout || '');
  process.stderr.write(cargo.stderr || '');
  if (cargo.status !== 0) {
    console.error('check-public-build: cargo check failed');
    exitWith(
      cargo.status ?? 1,
      'TypeScript passed but `cargo check --tests` failed on the public snapshot (errors above); fix the Rust that leans on private-only code, then rerun `node scripts/check-public-build.mjs`.',
    );
  }

  console.log('check-public-build: ok');
  setHint('The public snapshot passes tsc and cargo check without private-only paths; it is safe to publish as far as the build goes.');
} finally {
  // Drop junctions/symlinks first so recursive delete cannot follow into the host tree.
  for (const rel of ['node_modules']) {
    const p = join(work, rel);
    try {
      if (existsSync(p) && lstatSync(p).isSymbolicLink()) unlinkSync(p);
    } catch {
      /* ignore */
    }
  }
  if (worktreeAdded) {
    try {
      run(['worktree', 'remove', '--force', work]);
    } catch {
      rmSync(work, { recursive: true, force: true });
      try {
        run(['worktree', 'prune']);
      } catch {
        /* ignore */
      }
    }
  }
  rmSync(tmp, { recursive: true, force: true });
}
