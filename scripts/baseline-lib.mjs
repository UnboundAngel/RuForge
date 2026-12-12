/**
 * Shared plumbing for the shrink-only code checks (file-size, dup, knip, lint, text): reading a tree's
 * files, the files a push touches, and baselines split so Games paths stay in a private file.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pathMatchesGames, readGamesPatterns } from './games-leak.mjs';
import { isUnder, scheduledPrivatePathsOnDisk } from './scheduled-lib.mjs';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function git(args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
}

/** Tracked and untracked (not ignored) files of the working tree that pass `keep`. */
export function workingTreeTexts(keep) {
  const files = git(['ls-files', '--cached', '--others', '--exclude-standard', '-z']).split('\0').filter(Boolean);
  const out = new Map();
  for (const f of new Set(files)) {
    if (!keep(f)) continue;
    const abs = join(root, f);
    if (existsSync(abs)) out.set(f, readFileSync(abs, 'utf8'));
  }
  return out;
}

export function revTexts(rev, keep) {
  const entries = git(['ls-tree', '-r', '-z', rev])
    .split('\0')
    .filter(Boolean)
    .map((line) => {
      const [meta, path] = line.split('\t');
      const [, type, sha] = meta.split(' ');
      return { type, sha, path };
    })
    .filter((e) => e.type === 'blob' && keep(e.path));
  const res = spawnSync('git', ['cat-file', '--batch'], {
    cwd: root,
    input: entries.map((e) => e.sha).join('\n') + '\n',
    maxBuffer: 1 << 30,
  });
  if (res.status !== 0) throw new Error(`git cat-file failed: ${res.stderr}`);
  const buf = res.stdout;
  const out = new Map();
  let pos = 0;
  for (const e of entries) {
    const nl = buf.indexOf(0x0a, pos);
    const size = Number(buf.subarray(pos, nl).toString('utf8').split(' ')[2]);
    out.set(e.path, buf.subarray(nl + 1, nl + 1 + size).toString('utf8'));
    pos = nl + 1 + size + 1;
  }
  return out;
}

export function touchedBetween(base, rev) {
  return new Set(git(['diff', '--name-only', '-z', base, rev]).split('\0').filter(Boolean));
}

/** `--rev <sha> --since <base>` from argv, or null when checking the working tree. */
export function revArgs(args) {
  const at = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : null);
  return { rev: at('--rev'), since: at('--since') };
}

const readJson = (path) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {});

function writeJson(path, obj) {
  const sorted = Object.fromEntries(Object.entries(obj).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(path, `${JSON.stringify(sorted, null, 2)}\n`);
}

/** Games and unreleased scheduled features must not be named in anything that publishes. */
function privateSide() {
  const patterns = readGamesPatterns();
  const hidden = scheduledPrivatePathsOnDisk();
  return (path) => (pathMatchesGames(path, patterns) || isUnder(path, hidden) ? 'games' : 'pub');
}

/** `name` is the public baseline under scripts/, e.g. file-size-baseline.json; private paths use name.games.json. */
export function baselineStore(name) {
  const pub = join(root, 'scripts', name);
  const games = pub.replace(/\.json$/, '.games.json');
  return {
    load: () => ({ ...readJson(pub), ...readJson(games) }),
    /** Keeps each entry at min(old, current) while it is still over; drops the rest. Returns [lowered, dropped]. */
    tighten(current, isOver) {
      const prev = this.load();
      const side = privateSide();
      const next = { pub: {}, games: {} };
      for (const [path, base] of Object.entries(prev)) {
        const now = current.get(path);
        if (now == null || !isOver(path, now)) continue;
        next[side(path)][path] = Math.min(base, now);
      }
      writeJson(pub, next.pub);
      if (Object.keys(next.games).length || existsSync(games)) writeJson(games, next.games);
      const kept = { ...next.pub, ...next.games };
      return [
        Object.entries(kept).filter(([p, n]) => n < prev[p]).length,
        Object.keys(prev).length - Object.keys(kept).length,
      ];
    },
    /** Seeds every current value as the baseline; only for first adoption of a check. */
    seed(current) {
      const side = privateSide();
      const next = { pub: {}, games: {} };
      for (const [path, n] of current) if (n > 0) next[side(path)][path] = n;
      writeJson(pub, next.pub);
      writeJson(games, next.games);
    },
  };
}
