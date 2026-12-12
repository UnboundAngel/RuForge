#!/usr/bin/env node
import { appendFileSync, existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ARCHIVE,
  CHANGES_DIR,
  GAMES_ARCHIVE,
  NONE_TRAILER,
  git,
  gitOr,
  isAppPath,
  lastReleaseCommit,
  readChanges,
  root,
  shippingVersion,
  splitLine,
} from './changes-lib.mjs';

const UPCOMING = 'website/src/content/upcoming.json';

function usage(exit = 1) {
  console.error(`node scripts/changes.mjs list            this release's change files, the bump they add up to
node scripts/changes.mjs check           validate every change file
node scripts/changes.mjs audit           app commits since the last release with no change file and no "${NONE_TRAILER}"
node scripts/changes.mjs notes           write docs/agents/release/notes-<Shipping version>.json for release step 3
node scripts/changes.mjs archive <ver>   release step 9: move change files into ${ARCHIVE} and delete them
node scripts/changes.mjs find <text>     search released and unreleased lines
node scripts/changes.mjs upcoming        write ${UPCOMING} for the website changelog's Coming next card`);
  process.exit(exit);
}

function lines(changes, kind) {
  return changes.flatMap((c) => (c.data?.[kind] ?? []).map((line) => ({ line, c })));
}

function nextRelease(changes) {
  const kind = changes.some((c) => c.data?.bump === 'minor') || lines(changes, 'added').length >= 3 ? 'minor' : 'patch';
  const m = gitOr(['show', 'HEAD:updater.json']).match(/"version":\s*"(\d+)\.(\d+)\.(\d+)"/);
  if (!m) return { kind, version: null };
  const [maj, min, pat] = m.slice(1).map(Number);
  return { kind, version: kind === 'minor' ? `${maj}.${min + 1}.0` : `${maj}.${min}.${pat + 1}` };
}

function suggestedBump(changes) {
  const { kind, version } = nextRelease(changes);
  return version ? `${kind} (${version})` : kind;
}

function printErrors(changes) {
  const bad = changes.filter((c) => c.errors.length);
  for (const c of bad) for (const e of c.errors) console.error(`${c.file}: ${e}`);
  return bad.length;
}

function cmdList() {
  const changes = readChanges();
  const games = readChanges({ games: true });
  console.log(`# v${shippingVersion()} unreleased: ${changes.length} change files, bump ${suggestedBump(changes)}`);
  for (const kind of ['added', 'fixed']) {
    const rows = lines(changes, kind);
    console.log(`\n## ${kind} (${rows.length})`);
    for (const { line, c } of rows) console.log(`- ${line}  [${c.data.bump}, ${c.commit || 'uncommitted'}, ${c.file.split('/').pop()}]`);
  }
  if (games.length) console.log(`\n(${games.length} private Games change files, not in public notes)`);
  if (printErrors([...changes, ...games])) process.exit(1);
}

function cmdCheck() {
  const all = [...readChanges(), ...readChanges({ games: true })];
  const bad = printErrors(all);
  if (bad) {
    console.error(`${bad} change file(s) invalid. Format: AGENTS.md "Change files".`);
    process.exit(1);
  }
  console.log(`${all.length} change files ok`);
}

function cmdAudit() {
  let since = lastReleaseCommit();
  if (!since) {
    console.error('no release commit found in updater.json history');
    process.exit(1);
  }
  // Commits before change files existed were migrated by hand; auditing them would only list noise.
  const adopted = gitOr(['log', '--diff-filter=A', '--format=%H', '-1', '--', 'scripts/changes.mjs']);
  if (adopted) {
    try {
      git(['merge-base', '--is-ancestor', since, adopted]);
      since = adopted;
    } catch {
      // the release is newer than the adoption, so it stays the start
    }
  }
  const log = gitOr(['log', '--no-merges', '--format=%x1e%h%x1f%s%x1f%(trailers:key=Changelog,valueonly,separator=%x2c)', '--name-only', `${since}..HEAD`]);
  const missing = [];
  for (const block of log.split('\x1e').filter(Boolean)) {
    const [head, ...files] = block.trim().split('\n');
    const [hash, subject, trailer] = head.split('\x1f');
    if (/^none\b/i.test(trailer || '')) continue;
    if (files.some((f) => f.startsWith(`${CHANGES_DIR}/`))) continue;
    if (files.some(isAppPath)) missing.push(`${hash} ${subject.slice(0, 100)}`);
  }
  console.log(`# app commits since ${since.slice(0, 8)} with no change file and no "${NONE_TRAILER}": ${missing.length}`);
  for (const m of missing) console.log(`- ${m}`);
}

function cmdNotes() {
  const changes = readChanges();
  if (printErrors(changes)) process.exit(1);
  const v = shippingVersion();
  const out = `docs/agents/release/notes-${v}.json`;
  const body = {
    notes: '',
    additions: lines(changes, 'added').map((r) => r.line),
    fixes: lines(changes, 'fixed').map((r) => r.line),
  };
  writeFileSync(join(root, out), `${JSON.stringify(body, null, 2)}\n`, 'utf8');
  console.log(`wrote ${out}: ${body.additions.length} additions, ${body.fixes.length} fixes. Write the notes teaser there.`);
}

function archiveRows(changes, v) {
  return changes.flatMap((c) =>
    ['added', 'fixed'].flatMap((type) =>
      (c.data?.[type] ?? []).map((line) => JSON.stringify({ v, type, ...splitLine(line), at: c.at, commit: c.commit })),
    ),
  );
}

function cmdArchive(v) {
  if (!/^\d+\.\d+\.\d+$/.test(v || '')) usage();
  for (const [games, target] of [[false, ARCHIVE], [true, GAMES_ARCHIVE]]) {
    const changes = readChanges({ games });
    if (printErrors(changes)) process.exit(1);
    if (!changes.length) continue;
    const abs = join(root, target);
    const existing = existsSync(abs) ? readFileSync(abs, 'utf8') : '';
    const lead = existing && !existing.endsWith('\n') ? '\n' : '';
    appendFileSync(abs, lead + archiveRows(changes, v).map((r) => `${r}\n`).join(''), 'utf8');
    for (const c of changes) unlinkSync(join(root, c.file));
    console.log(`archived ${changes.length} change files to ${target} as v${v}`);
  }
  const notes = join(root, `docs/agents/release/notes-${v}.json`);
  if (existsSync(notes)) unlinkSync(notes);
}

function cmdFind(words) {
  const q = words.join(' ').trim().toLowerCase();
  if (!q) usage();
  const released = existsSync(join(root, ARCHIVE)) ? readFileSync(join(root, ARCHIVE), 'utf8').split(/\r?\n/) : [];
  for (const row of released) if (row.toLowerCase().includes(q)) console.log(row);
  for (const { line, c } of [...lines(readChanges(), 'added'), ...lines(readChanges(), 'fixed')]) {
    if (line.toLowerCase().includes(q)) console.log(`unreleased: ${line}  [${c.file}]`);
  }
}

// The date moves only when the lines do, so a push that changes no notes leaves the file (and the site) alone.
function cmdUpcoming() {
  const changes = readChanges();
  if (printErrors(changes)) process.exit(1);
  const abs = join(root, UPCOMING);
  const prev = existsSync(abs) ? JSON.parse(readFileSync(abs, 'utf8')) : null;
  const body = {
    version: nextRelease(changes).version,
    additions: lines(changes, 'added').map((r) => r.line),
    fixes: lines(changes, 'fixed').map((r) => r.line),
  };
  if (prev && JSON.stringify({ ...prev, updated: undefined }) === JSON.stringify(body)) return;
  const updated = new Date().toISOString().slice(0, 10);
  writeFileSync(abs, `${JSON.stringify({ ...body, updated }, null, 2)}\n`, 'utf8');
  console.log(`wrote ${UPCOMING}: ${body.additions.length} additions, ${body.fixes.length} fixes`);
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'list') cmdList();
else if (cmd === 'check') cmdCheck();
else if (cmd === 'audit') cmdAudit();
else if (cmd === 'notes') cmdNotes();
else if (cmd === 'archive') cmdArchive(rest[0]);
else if (cmd === 'find') cmdFind(rest);
else if (cmd === 'upcoming') cmdUpcoming();
else usage(cmd === '-h' || cmd === '--help' ? 0 : 1);
