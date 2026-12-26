import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll as after, test, vi } from 'vitest';

vi.setConfig({ testTimeout: 120000 });

const script = join(dirname(fileURLToPath(import.meta.url)), '../../scripts/worktrees.mjs');
const roots = [];
const ident = { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };

after(() => {
  for (const r of roots) rmSync(r, { recursive: true, force: true });
});

function g(cwd, ...args) {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout.trim();
}

function commit(cwd, file, text, msg = file) {
  writeFileSync(join(cwd, file), text);
  g(cwd, 'add', file);
  g(cwd, 'commit', '-m', msg);
}

function scratch() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'wt-test-')));
  roots.push(root);
  const main = join(root, 'main');
  mkdirSync(main);
  g(main, 'init', '-b', 'main');
  commit(main, 'a.txt', 'base\n');
  return { root, main, sessions: join(main, '.git', 'ruforge-sessions') };
}

function addWt(s, name) {
  const path = join(s.root, name);
  g(s.main, 'worktree', 'add', '-b', `wt/${name}`, path, 'main');
  return path;
}

function wt(cwd, ...args) {
  const r = spawnSync(process.execPath, [script, ...args, '--json'], { cwd, encoding: 'utf8', env: { ...process.env, ...ident } });
  return { code: r.status, json: JSON.parse(r.stdout), stderr: r.stderr };
}

const free = ['busy', '--minutes', '0'];

test('busy: dirty tree fires, ignored untracked dirs do not', () => {
  const s = scratch();
  assert.equal(wt(s.main, ...free).code, 0);
  mkdirSync(join(s.main, '.agents'));
  writeFileSync(join(s.main, '.agents', 'plan.md'), 'x');
  assert.equal(wt(s.main, ...free).code, 0);
  writeFileSync(join(s.main, 'dirty.txt'), 'x');
  const r = wt(s.main, ...free);
  assert.equal(r.code, 1);
  assert.deepEqual(r.json.signals.map((x) => x.kind), ['dirty']);
});

test('busy: fresh repo counts as recent activity', () => {
  const s = scratch();
  const r = wt(s.main, 'busy');
  assert.equal(r.code, 1);
  assert.ok(r.json.signals.some((x) => x.kind === 'recent'));
});

test('busy: live marker blocks, dead marker is deleted', async () => {
  const s = scratch();
  mkdirSync(s.sessions, { recursive: true });
  const sleeper = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  const file = join(s.sessions, `${sleeper.pid}.json`);
  writeFileSync(file, JSON.stringify({ pid: sleeper.pid, started: new Date().toISOString(), note: 'other' }));
  const live = wt(s.main, ...free);
  assert.equal(live.code, 1);
  assert.deepEqual(live.json.signals.map((x) => x.kind), ['marker']);
  assert.ok(existsSync(file));

  await new Promise((res) => {
    sleeper.once('exit', res);
    sleeper.kill();
  });
  const dead = wt(s.main, ...free);
  assert.equal(dead.code, 0);
  assert.equal(dead.json.dead_markers_removed, 1);
  assert.ok(!existsSync(file));
});

test('busy --mark registers the caller, --unmark removes it', () => {
  const s = scratch();
  const marked = wt(s.main, ...free, '--mark', 'me');
  assert.equal(marked.code, 0);
  assert.equal(marked.json.marked, true);
  assert.ok(existsSync(join(s.sessions, `${process.pid}.json`)));
  assert.equal(wt(s.main, ...free).code, 1);
  assert.equal(wt(s.main, 'busy', '--unmark').json.unmarked, true);
  assert.equal(wt(s.main, ...free).code, 0);
});

test('new: activity and unrelated dirty files create nothing; only an overlap does', () => {
  const s = scratch();
  commit(s.main, 'b.txt', 'base\n');
  mkdirSync(join(s.main, 'src'));
  writeFileSync(join(s.main, 'src', 'theirs.ts'), 'x');
  writeFileSync(join(s.main, 'a.txt'), 'edited by another session\n');
  const unrelated = wt(s.main, 'new', 'foo', '--files', 'b.txt', 'lib');
  assert.equal(unrelated.code, 0);
  assert.equal(unrelated.json.created, false);
  assert.equal(wt(s.main, 'new', 'foo').json.created, false);
  const sameFile = wt(s.main, 'new', 'foo', '--files', 'a.txt');
  assert.equal(sameFile.json.created, true);
  assert.deepEqual(sameFile.json.overlaps, ['a.txt']);
  const folder = wt(s.main, 'new', 'bar', '--files', 'src/theirs.ts');
  assert.equal(folder.json.created, true);
  assert.deepEqual(folder.json.overlaps, ['src']);
});

test('new: --force creates outside the repo', () => {
  const s = scratch();
  const made = wt(s.main, 'new', 'foo', '--force');
  assert.equal(made.code, 0);
  assert.equal(made.json.path, join(s.root, 'ruforge-worktrees', 'foo'));
  assert.ok(existsSync(made.json.path));
  assert.equal(g(s.main, 'branch', '--list', 'wt/foo'), '+ wt/foo');
  assert.ok(existsSync(join(s.sessions, `${process.pid}.json`)));
});

function states(s, cwd = s.main) {
  const r = wt(cwd, 'list');
  return Object.fromEntries(r.json.worktrees.map((w) => [w.branch, w.state]));
}

function threeWorktrees(s) {
  const a = addWt(s, 'a'); // merged, clean
  const b = addWt(s, 'b'); // merged, dirty
  writeFileSync(join(b, 'scratch.txt'), 'x');
  const c = addWt(s, 'c'); // unmerged
  commit(c, 'c.txt', 'c\n');
  return { a, b, c };
}

test('list: removable, merged-dirty, unmerged, main, current', () => {
  const s = scratch();
  const { c } = threeWorktrees(s);
  assert.deepEqual(states(s), {
    main: 'main',
    'wt/a': 'removable',
    'wt/b': 'merged-dirty',
    'wt/c': 'unmerged',
  });
  assert.equal(states(s, c)['wt/c'], 'current');
});

test('clean removes only removable worktrees and their branches', () => {
  const s = scratch();
  const { a, b, c } = threeWorktrees(s);
  const dry = wt(s.main, 'clean', '--dry-run');
  assert.equal(dry.json.removed.length, 1);
  assert.ok(existsSync(a));
  const r = wt(s.main, 'clean');
  assert.equal(r.code, 0);
  assert.deepEqual(r.json.removed.map((x) => x.branch), ['wt/a']);
  assert.equal(r.json.removed[0].branchDeleted, true);
  assert.ok(!existsSync(a) && existsSync(b) && existsSync(c));
  assert.equal(g(s.main, 'branch', '--list', 'wt/a'), '');
  assert.equal(g(s.main, 'branch', '--list', 'wt/c'), '+ wt/c');
  assert.deepEqual(r.json.kept.map((k) => k.branch).sort(), ['main', 'wt/b', 'wt/c']);
});

test('clean skips a removable worktree held by a live marker', () => {
  const s = scratch();
  const a = addWt(s, 'a');
  mkdirSync(s.sessions, { recursive: true });
  writeFileSync(join(s.sessions, `${process.pid}.json`), JSON.stringify({ pid: process.pid, started: 'now', note: 'n', path: a }));
  const r = wt(s.main, 'clean');
  assert.equal(r.json.removed.length, 0);
  assert.ok(existsSync(a));
});

test('finish rebases, fast-forwards main, removes worktree and branch', () => {
  const s = scratch();
  const d = addWt(s, 'd');
  commit(d, 'd.txt', 'd\n');
  commit(s.main, 'm.txt', 'm\n'); // main moved on, so a rebase is needed
  const r = wt(d, 'finish');
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.json.merged, true);
  assert.equal(r.json.removed, true);
  assert.ok(!existsSync(d));
  assert.ok(existsSync(join(s.main, 'd.txt')));
  assert.equal(g(s.main, 'branch', '--list', 'wt/d'), '');
  assert.equal(g(s.main, 'status', '--porcelain'), '');
  assert.equal(g(s.main, 'log', '--format=%s', '-3'), 'd.txt\nm.txt\na.txt');
});

test('finish refuses uncommitted changes', () => {
  const s = scratch();
  const d = addWt(s, 'd');
  writeFileSync(join(d, 'wip.txt'), 'x');
  const r = wt(d, 'finish');
  assert.equal(r.code, 1);
  assert.equal(r.json.error.code, 'dirty');
  assert.ok(existsSync(d));
});

test('finish aborts a conflicting rebase and leaves everything intact', () => {
  const s = scratch();
  const d = addWt(s, 'd');
  commit(d, 'a.txt', 'branch\n', 'branch edit');
  commit(s.main, 'a.txt', 'main\n', 'main edit');
  const mainHead = g(s.main, 'rev-parse', 'HEAD');
  const branchHead = g(d, 'rev-parse', 'HEAD');
  const r = wt(d, 'finish');
  assert.equal(r.code, 1);
  assert.equal(r.json.error.code, 'rebase-conflict');
  assert.match(r.json.hint, /worktree .*branch wt\/d/);
  assert.ok(existsSync(d));
  assert.equal(g(d, 'branch', '--show-current'), 'wt/d');
  assert.equal(g(d, 'status', '--porcelain'), '');
  assert.equal(g(d, 'rev-parse', 'HEAD'), branchHead);
  assert.equal(g(s.main, 'rev-parse', 'HEAD'), mainHead);
});
