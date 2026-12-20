// Git and status helpers for worktrees.mjs: repo context, porcelain parsing, result shapes.
import { spawnSync } from 'node:child_process';
import { realpathSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const CMD = 'node scripts/worktrees.mjs';
const IGNORED_UNTRACKED = ['?? .agents/', '?? .screenshots/'];

export function git(cwd, args) {
  // Optional locks off so read-only commands never bump the index mtime that `busy` reads.
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' } });
  return { ok: r.status === 0, out: r.stdout || '', err: (r.stderr || r.error?.message || '').trim() };
}

// realpath so 8.3 short temp paths and git's long paths compare equal on Windows.
export function key(p) {
  let real;
  try {
    real = realpathSync.native(p);
  } catch {
    real = resolve(p);
  }
  const k = real.replace(/\\/g, '/').replace(/\/+$/, '');
  return process.platform === 'win32' ? k.toLowerCase() : k;
}

export const q = (p) => `"${p}"`;
export const mtime = (p) => {
  try {
    return statSync(p).mtimeMs;
  } catch {
    return 0;
  }
};

export const done = (text, data, hint, code = 0) => ({ ok: true, code, text, data, hint });
export const fail = (code, message, hint, data = {}, exit = 1) => ({
  ok: false,
  code: exit,
  text: message,
  data,
  error: { code, message },
  hint,
});

function parseWorktrees(out) {
  return out
    .split(/\r?\n\r?\n/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((block) => {
      const wt = { path: '', head: '', branch: null, bare: false };
      for (const line of block.split(/\r?\n/)) {
        if (line.startsWith('worktree ')) wt.path = resolve(line.slice(9));
        else if (line.startsWith('HEAD ')) wt.head = line.slice(5);
        else if (line.startsWith('branch ')) wt.branch = line.slice(7).replace('refs/heads/', '');
        else if (line === 'bare') wt.bare = true;
      }
      return wt;
    })
    .filter((w) => !w.bare);
}

export function context(cwd) {
  const wl = git(cwd, ['worktree', 'list', '--porcelain']);
  if (!wl.ok) {
    return { error: fail('not-a-repo', `Not inside a git repository: ${wl.err}`, `Run \`${CMD}\` from inside a RuForge checkout or worktree.`) };
  }
  const wts = parseWorktrees(wl.out);
  const main = wts.find((w) => w.branch === 'main');
  if (!main) {
    return { error: fail('no-main', 'No worktree has `main` checked out.', 'Check out `main` in the primary checkout (`git switch main`), then rerun.') };
  }
  const top = git(cwd, ['rev-parse', '--show-toplevel']).out.trim();
  const common = resolve(cwd, git(cwd, ['rev-parse', '--git-common-dir']).out.trim());
  return { cwd, wts, main, current: top ? resolve(top) : '', sessionsDir: join(common, 'ruforge-sessions') };
}

export const gitDir = (path) => resolve(path, git(path, ['rev-parse', '--git-dir']).out.trim());

export function dirtyLines(path) {
  return git(path, ['status', '--porcelain'])
    .out.split(/\r?\n/)
    .filter((l) => l && !IGNORED_UNTRACKED.some((p) => l.startsWith(p)));
}

/** Uncommitted paths in main that equal, contain or sit inside one of `planned` (repo-relative). */
export function overlaps(main, planned) {
  const norm = (p) => p.replace(/\\/g, '/').replace(/\/+$/, '');
  const want = planned.map(norm).filter((p) => p && !p.startsWith('..'));
  const dirty = dirtyLines(main).map((l) => norm(l.slice(3).split(' -> ').pop().replace(/^"|"$/g, '')));
  const within = (a, b) => a === b || a.startsWith(`${b}/`);
  return dirty.filter((d) => want.some((w) => within(d, w) || within(w, d)));
}
