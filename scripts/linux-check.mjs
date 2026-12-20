#!/usr/bin/env node
/**
 * Local Linux compile check: `cargo check` for the Linux target, run directly on a Linux host or inside WSL
 * on Windows, so Windows-only Rust never breaks the Linux build and no CI minutes are spent. Reuses the WSL
 * setup of scripts/build-linux.sh (distro Ubuntu-22.04, tree ~/ruforge-linux-build) and keeps a persistent
 * target dir for incremental reruns. CARGO in the environment replaces the cargo binary it calls.
 *
 *   node scripts/linux-check.mjs [--rev <sha> --since <base>] [--force] [--strict] [--json]
 *
 * Without --force it runs only when the range touches Linux-relevant paths. A missing WSL, distro or
 * toolchain warns and exits 0 so the tool never blocks a push, unless --strict.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exitWith, printJson, setHint, useHints } from './agent-hint.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const DISTRO = 'Ubuntu-22.04';
const NATIVE = process.platform === 'linux';

/** Paths whose change can break the Linux compile. */
export function linuxRelevant(paths) {
  return paths.some((raw) => {
    const p = raw.replace(/\\/g, '/');
    if (p.startsWith('src-tauri/target')) return false;
    return (
      p.startsWith('src-tauri/') ||
      p === 'website/public/tools-v2.json' ||
      p === 'website/public/tools.json' ||
      /(^|\/)Cargo\.(toml|lock)$/.test(p) ||
      p === 'src-tauri/tauri.linux.conf.json'
    );
  });
}

/** D:\ruforge -> /mnt/d/ruforge, without asking WSL (and without Git Bash path conversion). */
function toWslPath(winPath) {
  const m = /^([A-Za-z]):[\\/](.*)$/.exec(winPath);
  return m ? `/mnt/${m[1].toLowerCase()}/${m[2].replace(/\\/g, '/')}` : winPath;
}

const REMOTE = readFileSync(join(root, 'scripts', 'linux-check.sh'), 'utf8');

function parseArgs(argv) {
  const opts = { force: false, strict: false, json: false, rev: null, since: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--force') opts.force = true;
    else if (a === '--strict') opts.strict = true;
    else if (a === '--json') opts.json = true;
    else if (a === '--rev') opts.rev = argv[++i];
    else if (a === '--since') opts.since = argv[++i];
    else return { error: a };
  }
  return opts;
}

function changedPaths(rev, since) {
  const out = execFileSync('git', ['diff', '--name-only', '-z', since, rev], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  return out.split('\0').filter(Boolean);
}

function distroInstalled() {
  const r = spawnSync('wsl', ['-l', '-q'], { encoding: 'utf16le' });
  if (r.error || r.status !== 0) return false;
  return r.stdout.replace(/\0/g, '').split(/\r?\n/).some((l) => l.trim() === DISTRO);
}

/** On a Linux host the check runs in place; on Windows it is piped into the WSL distro. */
function runCheck() {
  const spawnOpts = { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 };
  if (NATIVE) return spawnSync('bash', [join(root, 'scripts', 'linux-check.sh'), root], spawnOpts);
  return spawnSync('wsl', ['-d', DISTRO, '-u', 'root', 'bash', '-s', '--', toWslPath(root)], {
    ...spawnOpts,
    input: REMOTE,
    env: { ...process.env, MSYS_NO_PATHCONV: '1' },
  });
}

function finish(opts, result, code, hint) {
  if (opts.json) {
    printJson({ ok: code === 0, exit_code: code, ...result }, hint);
    process.exit(code);
  }
  exitWith(code, hint);
}

function main() {
  useHints();
  const opts = parseArgs(process.argv.slice(2));
  if (opts.error) {
    console.error(`unknown argument: ${opts.error}`);
    exitWith(2, 'Only --rev, --since, --force, --strict and --json are accepted; rerun node scripts/linux-check.mjs with those.');
  }

  if (!opts.force && opts.rev && opts.since) {
    let paths;
    try {
      paths = changedPaths(opts.rev, opts.since);
    } catch {
      paths = null;
    }
    if (paths && !linuxRelevant(paths)) {
      console.log('linux-check: no Linux-relevant paths changed, skipped.');
      finish(opts, { skipped: true }, 0, 'No Rust or Cargo files changed in this range, so the Linux check was skipped; add --force to run it anyway.');
    }
  }

  const absent = (why) => {
    console.warn(`linux-check: ${why}; Linux compile NOT verified.`);
    const setup = NATIVE ? 'install rustup and libwebkit2gtk-4.1-dev' : 'set up WSL per scripts/build-linux-wsl.ps1';
    const hint = `The Linux check could not run (${why}) and was skipped; ${setup} or push anyway.`;
    if (opts.strict) finish(opts, { skipped: false, error: { code: 'tool_missing', message: why } }, 1, hint);
    finish(opts, { skipped: true, warning: why }, 0, hint);
  };

  if (!NATIVE && process.platform !== 'win32') absent('this check runs on Linux or drives WSL on Windows, not on this OS');
  if (!NATIVE && !distroInstalled()) absent(`WSL distro ${DISTRO} is not installed`);

  const started = Date.now();
  const logFile = join(mkdtempSync(join(tmpdir(), 'ruforge-linux-check-')), 'cargo.log');
  const r = runCheck();
  const secs = Math.round((Date.now() - started) / 1000);
  const output = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  try {
    writeFileSync(logFile, output);
  } catch {
    // the log is a convenience; the tail below still prints
  }

  if (r.error) absent(`${NATIVE ? 'bash' : 'wsl'} failed to start: ${r.error.message}`);
  if (r.status === 90) absent(output.split('\n').find((l) => l.includes('RUFORGE_MISSING'))?.replace('RUFORGE_MISSING: ', '').trim() ?? 'toolchain missing');
  if (r.status === 0) {
    console.log(`linux-check: cargo check passed in ${secs}s (log: ${logFile})`);
    finish(opts, { seconds: secs, log: logFile }, 0, `The Linux cargo check passed in ${secs}s; the push can go ahead.`);
  }

  const lines = output.split(/\r?\n/);
  const errs = lines.filter((l) => /^(error|warning: unused)|^\s+-->/.test(l));
  console.error(`linux-check: cargo check FAILED in ${secs}s (full log: ${logFile})`);
  console.error((errs.length ? errs.slice(0, 60) : lines.slice(-40)).join('\n'));
  finish(opts, { seconds: secs, log: logFile, error: { code: 'cargo_check_failed', message: 'cargo check failed for the Linux target' } }, 1,
    `The Linux build is broken by this change (errors above, full log at ${logFile}); fix the Windows-only code behind a cfg and rerun node scripts/linux-check.mjs --force.`);
}

const realKey = (p) => {
  const r = realpathSync.native(p);
  return process.platform === 'win32' ? r.toLowerCase() : r;
};
if (process.argv[1] && realKey(fileURLToPath(import.meta.url)) === realKey(process.argv[1])) main();
