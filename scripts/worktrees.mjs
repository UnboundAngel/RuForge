#!/usr/bin/env node
/**
 * Keeps local git worktrees rare and honest: sessions share the main checkout and commit with
 * `--only`, so `new` makes a worktree only when another session's uncommitted files overlap the
 * files you plan to edit (or with --force), and `clean` leaves none behind after merge.
 *
 *   node scripts/worktrees.mjs busy [--minutes N] [--mark "<note>" | --unmark]
 *   node scripts/worktrees.mjs new <name> --files <path>... [--force]
 *   node scripts/worktrees.mjs list            (default)
 *   node scripts/worktrees.mjs clean [--dry-run]
 *   node scripts/worktrees.mjs finish
 *
 * Every subcommand takes --json. Exit 0 ok / free, 1 failure / busy, 2 usage.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { useHints } from './agent-hint.mjs';
import { emit, parseArgs } from './worktrees-cli.mjs';
import { CMD, context, dirtyLines, done, fail, git, gitDir, key, mtime, overlaps, q } from './worktrees-lib.mjs';

const DAY = 86400000;
const STALE_DAYS = 3;

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
}

/** Live markers; dead ones are deleted as they are seen. */
function readMarkers(dir) {
  const live = [];
  let dead = 0;
  if (!existsSync(dir)) return { live, dead };
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.json')) continue;
    const file = join(dir, f);
    let m = null;
    try {
      m = JSON.parse(readFileSync(file, 'utf8'));
    } catch {
      m = null;
    }
    if (m && pidAlive(m.pid)) {
      live.push({ ...m, file });
    } else {
      rmSync(file, { force: true });
      dead++;
    }
  }
  return { live, dead };
}

// The marker pid is the calling shell's parent, since this process exits right away.
function writeMarker(ctx, note, path) {
  mkdirSync(ctx.sessionsDir, { recursive: true });
  const marker = { pid: process.ppid, started: new Date().toISOString(), note, path: resolve(path) };
  writeFileSync(join(ctx.sessionsDir, `${process.ppid}.json`), `${JSON.stringify(marker, null, 2)}\n`);
  return marker;
}

function busyCheck(ctx, minutes) {
  const main = ctx.main.path;
  const gd = gitDir(main);
  const newest = Math.max(mtime(join(gd, 'index')), mtime(join(gd, 'logs', 'HEAD')));
  const signals = [];
  const dirty = dirtyLines(main);
  if (dirty.length) signals.push({ kind: 'dirty', detail: `${dirty.length} uncommitted change(s) in ${main}` });
  const { live, dead } = readMarkers(ctx.sessionsDir);
  for (const m of live) {
    if (m.path && key(m.path) !== key(main)) continue;
    signals.push({ kind: 'marker', detail: `live session pid ${m.pid} (${m.note || 'no note'}) since ${m.started}` });
  }
  const idle = Date.now() - newest;
  if (newest && idle < minutes * 60000) {
    signals.push({ kind: 'recent', detail: `main checkout index/HEAD touched ${Math.round(idle / 1000)}s ago (window ${minutes} min)` });
  }
  return { busy: signals.length > 0, signals, deadMarkersRemoved: dead, main };
}

function cmdBusy(ctx, o) {
  const b = busyCheck(ctx, o.minutes);
  if (o.unmark) {
    const file = join(ctx.sessionsDir, `${process.ppid}.json`);
    const had = existsSync(file);
    rmSync(file, { force: true });
    return done(had ? 'Session marker removed.' : 'No session marker for this shell.', { unmarked: had }, 'Marker cleared; the main checkout counts as free once no other signal fires.');
  }
  let marked = false;
  if (o.mark !== null && (!b.busy || key(ctx.current) !== key(b.main))) {
    writeMarker(ctx, o.mark, ctx.current || b.main);
    marked = true;
  }
  const text = b.busy
    ? `busy: ${b.main}\n${b.signals.map((s) => `  ${s.kind}: ${s.detail}`).join('\n')}`
    : `free: ${b.main}`;
  const data = { busy: b.busy, signals: b.signals, dead_markers_removed: b.deadMarkersRemoved, main: b.main, marked };
  const hint = b.busy
    ? `Another session is active in ${b.main}; still work there and commit only your files with --only, unless \`${CMD} new <name> --files <your files>\` finds an overlap.`
    : `Main checkout is free; work directly in ${b.main}${o.mark === null ? ` and register with \`${CMD} busy --mark "<note>"\`` : ' (marker written)'}.`;
  return done(text, data, hint, b.busy ? 1 : 0);
}

function cmdNew(ctx, name, o) {
  if (!name || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name)) {
    return fail('usage', 'Usage: new <name> --files <path>... (name: letters, digits, . _ -)', `Rerun as \`${CMD} new <name> --files <the files you will edit>\`.`, {}, 2);
  }
  const main = ctx.main.path;
  const clashes = overlaps(main, o.files.map((f) => relative(main, resolve(ctx.cwd, f))));
  if (!clashes.length && !o.force) {
    const why = o.files.length ? 'no uncommitted change in main touches those files' : 'no --files given to check';
    return done(
      `Work directly in ${main}; ${why}, so no worktree was created.`,
      { created: false, path: main, overlaps: [] },
      `Work in ${main} and commit only your files with \`node scripts/triggers/run.mjs "commit and push" --only <your files> -m "<what changed>"\`.`,
    );
  }
  const path = join(dirname(main), 'ruforge-worktrees', name);
  const rel = relative(main, path);
  if (!rel.startsWith('..') && !isAbsolute(rel)) {
    return fail('inside-repo', `Worktree path ${path} is inside the repo.`, 'Worktrees must live outside the repo; this is a bug in the path rule, report it.');
  }
  if (existsSync(path)) return fail('path-exists', `${path} already exists.`, `Pick another name or remove it with \`${CMD} clean\`.`);
  const branch = `wt/${name}`;
  if (git(main, ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`]).ok) {
    return fail('branch-exists', `Branch ${branch} already exists.`, `Pick another name or run \`${CMD} list\` to see what holds it.`);
  }
  mkdirSync(dirname(path), { recursive: true });
  const add = git(main, ['worktree', 'add', '-b', branch, path, 'main']);
  if (!add.ok) return fail('add-failed', add.err, 'git could not create the worktree; read the message above and fix its cause.');
  writeMarker(ctx, branch, path);
  return done(path, { created: true, path, branch, overlaps: clashes }, `Worktree ready; work in ${path}, and when done run \`${CMD} finish\` from inside it.`);
}

function isMerged(cwd, ref) {
  if (git(cwd, ['merge-base', '--is-ancestor', ref, 'main']).ok) return true;
  const c = git(cwd, ['cherry', 'main', ref]);
  return c.ok && !c.out.split(/\r?\n/).some((l) => l.startsWith('+'));
}

function inspect(ctx, wt, markers) {
  const isMain = key(wt.path) === key(ctx.main.path);
  const isCurrent = key(wt.path) === key(ctx.current);
  const base = { path: wt.path, branch: wt.branch };
  if (!existsSync(wt.path)) {
    return { ...base, ageDays: null, merged: null, dirty: 0, ahead: 0, held: false, state: 'prunable' };
  }
  const ref = wt.branch ?? wt.head;
  const dirty = dirtyLines(wt.path);
  const merged = isMerged(wt.path, ref);
  const ahead = Number(git(wt.path, ['rev-list', '--count', `main..${ref}`]).out.trim()) || 0;
  const commitMs = (Number(git(wt.path, ['log', '-1', '--format=%ct', ref]).out.trim()) || 0) * 1000;
  // Walking the checkout for file mtimes would crawl node_modules; the index plus dirty files is the activity that matters.
  const gd = gitDir(wt.path);
  let modMs = mtime(join(gd, 'index'));
  for (const l of dirty) modMs = Math.max(modMs, mtime(join(wt.path, l.slice(3).replace(/^"|"$/g, ''))));
  const ageDays = Math.round(((Date.now() - Math.max(commitMs, modMs)) / DAY) * 10) / 10;
  const held = markers.find((m) => m.path && key(m.path) === key(wt.path)) ?? null;
  let state;
  if (isMain) state = 'main';
  else if (isCurrent) state = 'current';
  else if ((!merged || dirty.length) && ageDays > STALE_DAYS) state = 'stale';
  else if (!merged) state = 'unmerged';
  else if (dirty.length) state = 'merged-dirty';
  else state = 'removable';
  return { ...base, ageDays, merged, dirty: dirty.length, ahead, held: held ? held.pid : false, state };
}

function inspectAll(ctx) {
  const { live } = readMarkers(ctx.sessionsDir);
  return ctx.wts
    .map((w) => inspect(ctx, w, live))
    .sort((a, b) => (b.ageDays ?? Infinity) - (a.ageDays ?? Infinity));
}

/** The shared parent goes with its last worktree; a non-empty one refuses and stays. */
function dropEmptyHome(main) {
  try {
    rmdirSync(join(dirname(main), 'ruforge-worktrees'));
  } catch {
    // missing or still in use
  }
}

const pad = (v, n) => String(v ?? '-').padEnd(n);

function cmdList(ctx) {
  const rows = inspectAll(ctx);
  const header = `${pad('STATE', 13)}${pad('AGE(d)', 7)}${pad('AHEAD', 6)}${pad('DIRTY', 6)}${pad('MERGED', 7)}${pad('HELD', 7)}${pad('BRANCH', 28)}PATH`;
  const lines = rows.map((r) => `${pad(r.state, 13)}${pad(r.ageDays, 7)}${pad(r.ahead, 6)}${pad(r.dirty, 6)}${pad(r.merged, 7)}${pad(r.held, 7)}${pad(r.branch ?? '(detached)', 28)}${r.path}`);
  const removable = rows.filter((r) => r.state === 'removable' && !r.held).length;
  const hint = removable
    ? `${removable} worktree(s) are merged and clean; run \`${CMD} clean\` to remove them.`
    : `Nothing removable among ${rows.length} worktree(s); finish yours with \`${CMD} finish\` from inside it.`;
  return done([header, ...lines].join('\n'), { worktrees: rows }, hint);
}

function keepReason(r) {
  if (r.state === 'main') return 'main checkout';
  if (r.state === 'current') return 'you are running from it';
  if (r.held) return `live session marker (pid ${r.held})`;
  const parts = [];
  if (!r.merged) parts.push(`${r.ahead} commit(s) not in main`);
  if (r.dirty) parts.push(`${r.dirty} uncommitted change(s)`);
  return `${r.state}: ${parts.join(', ')}`;
}

function cmdClean(ctx, o) {
  const rows = inspectAll(ctx);
  const main = ctx.main.path;
  const removed = [];
  const kept = [];
  for (const r of rows) {
    if (r.state === 'prunable') continue;
    if (r.state !== 'removable' || r.held) {
      kept.push({ path: r.path, branch: r.branch, state: r.state, reason: keepReason(r) });
      continue;
    }
    if (o.dryRun) {
      removed.push({ path: r.path, branch: r.branch, dryRun: true });
      continue;
    }
    const rm = git(main, ['worktree', 'remove', r.path]);
    if (!rm.ok) {
      kept.push({ path: r.path, branch: r.branch, state: r.state, reason: `git refused removal: ${rm.err}` });
      continue;
    }
    const br = r.branch ? git(main, ['branch', '-d', r.branch]) : { ok: true };
    removed.push({ path: r.path, branch: r.branch, branchDeleted: br.ok, ...(br.ok ? {} : { branchNote: br.err }) });
  }
  if (!o.dryRun) {
    git(main, ['worktree', 'prune']);
    dropEmptyHome(main);
  }
  const verb = o.dryRun ? 'would remove' : 'removed';
  const text = [
    `${verb}: ${removed.length}`,
    ...removed.map((r) => `  ${r.path} (${r.branch ?? 'detached'})${r.branchDeleted === false ? ` branch kept: ${r.branchNote}` : ''}`),
    `left: ${kept.length}`,
    ...kept.map((k) => `  ${k.path} (${k.branch ?? 'detached'}) ${k.reason}`),
  ].join('\n');
  const hint = o.dryRun
    ? `Dry run only; run \`${CMD} clean\` to remove ${removed.length} worktree(s).`
    : `${removed.length} removed, ${kept.length} left; ${kept.length ? `\`${CMD} list\` shows what holds the rest.` : 'nothing else to do.'}`;
  return done(text, { removed, kept, dry_run: o.dryRun }, hint);
}

function cmdFinish(ctx) {
  const main = ctx.main.path;
  const cur = ctx.wts.find((w) => key(w.path) === key(ctx.current));
  if (!cur || key(cur.path) === key(main)) {
    return fail('not-in-worktree', 'finish must run from inside a session worktree, not the main checkout.', 'cd into your worktree (see `list`) and rerun finish.');
  }
  if (!cur.branch) return fail('detached', 'The worktree has a detached HEAD; there is no branch to merge.', 'Create a branch (`git switch -c wt/<name>`) and rerun finish.');
  const facts = (left) => `Report to the lead: worktree ${cur.path}, branch ${cur.branch}, left: ${left}.`;
  const data = { path: cur.path, branch: cur.branch };
  const dirty = dirtyLines(cur.path);
  if (dirty.length) {
    return fail('dirty', `${dirty.length} uncommitted change(s) in ${cur.path}.`, `Commit your own files only (git add <files>; git commit), then rerun finish. ${facts('uncommitted changes, nothing merged')}`, data);
  }
  const rebase = git(cur.path, ['rebase', 'main']);
  if (!rebase.ok) {
    git(cur.path, ['rebase', '--abort']);
    return fail('rebase-conflict', `Rebase onto main conflicted: ${rebase.err}`, `Rebase aborted, worktree intact; resolve by hand or report. ${facts('branch not rebased and not merged into main')}`, data);
  }
  const ff = git(main, ['merge', '--ff-only', cur.branch]);
  if (!ff.ok) {
    return fail('ff-failed', `Fast-forward of main refused: ${ff.err}`, `main is untouched. ${facts('rebased branch not merged into main (overlapping local changes in the main checkout or main moved)')}`, data);
  }
  // A process cannot remove its own cwd on Windows, so step out first.
  try {
    process.chdir(main);
  } catch {
    // removal below reports the real cause
  }
  const { live } = readMarkers(ctx.sessionsDir);
  for (const m of live) if (m.path && key(m.path) === key(cur.path)) rmSync(m.file, { force: true });
  const rm = git(main, ['worktree', 'remove', cur.path]);
  if (!rm.ok) {
    const next = `git -C ${q(main)} worktree remove ${q(cur.path)} && git -C ${q(main)} branch -d ${cur.branch}`;
    return done(
      `Merged ${cur.branch} into main (fast-forward). Worktree not removed: ${rm.err}`,
      { ...data, merged: true, removed: false, next_command: next },
      `Merged; leave ${cur.path} (cd elsewhere) and run \`${next}\`.`,
    );
  }
  dropEmptyHome(main);
  const br = git(main, ['branch', '-d', cur.branch]);
  const text = `Merged ${cur.branch} into main, removed ${cur.path}${br.ok ? ' and deleted the branch' : `; branch kept: ${br.err}`}.`;
  return done(text, { ...data, merged: true, removed: true, branchDeleted: br.ok }, `Merged into local main; run \`commit and push\` from ${main} to publish.`);
}

function main() {
  useHints();
  const parsed = parseArgs(process.argv.slice(2));
  const usageHint = `Rerun as \`${CMD} [busy|new <name>|list|clean|finish] [--json]\`.`;
  if (parsed.error) emit(fail('usage', parsed.error, usageHint, {}, 2), process.argv.includes('--json'));
  const { o, positional } = parsed;
  const sub = positional[0] ?? 'list';
  const ctx = context(process.cwd());
  if (ctx.error) emit(ctx.error, o.json);
  const commands = {
    busy: () => cmdBusy(ctx, o),
    new: () => cmdNew(ctx, positional[1], o),
    list: () => cmdList(ctx),
    clean: () => cmdClean(ctx, o),
    finish: () => cmdFinish(ctx),
  };
  emit(commands[sub]?.() ?? fail('usage', `Unknown subcommand ${sub}`, usageHint, {}, 2), o.json);
}

main();
