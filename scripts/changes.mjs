#!/usr/bin/env node
import { appendFileSync, existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { siteCalendarDate } from './calendar-date.mjs';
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
  changeGroups,
  shippingVersion,
  splitLine,
} from './changes-lib.mjs';
import { exitWith, setHint, useHints } from './agent-hint.mjs';

const UPCOMING = 'website/src/content/upcoming.json';
useHints();

function usage(exit = 1, why = 'that is not a changes.mjs command') {
  console.error(`node scripts/changes.mjs list            this release's change files, the bump they add up to
node scripts/changes.mjs check           validate every change file
node scripts/changes.mjs audit           app commits since the last release with no change file and no "${NONE_TRAILER}"
node scripts/changes.mjs notes           write docs/agents/release/notes-<Shipping version>.json for release step 3
node scripts/changes.mjs groups          redo that file's Version tab cards after editing its lines
node scripts/changes.mjs archive <ver>   release step 9: move change files into ${ARCHIVE} and delete them
node scripts/changes.mjs find <text>     search released and unreleased lines
node scripts/changes.mjs upcoming        write ${UPCOMING} for the website changelog's Coming next card`);
  exitWith(
    exit,
    exit
      ? `${why}; rerun with one of the commands above, e.g. \`node scripts/changes.mjs list\`.`
      : 'Printed the changes.mjs commands; start with `node scripts/changes.mjs list` to see this release.',
  );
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

/** Stops the command when any change file is invalid, saying which command to rerun once they are fixed. */
function exitOnInvalid(changes, rerun) {
  const bad = printErrors(changes);
  if (!bad) return;
  exitWith(
    1,
    `${bad} change file(s) are invalid (listed above); fix them to the format in AGENTS.md "Change files" and rerun \`node scripts/changes.mjs ${rerun}\`.`,
  );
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
  if (games.length) console.log(`\n(${games.length} change files in changes/games/; Games is public now, move them up to changes/)`);
  const held = readChanges({ held: true }).length;
  if (held) console.log(`\n(${held} Linux change files held in changes/held/linux/ until the Linux release gate in STATE.md passes)`);
  exitOnInvalid([...changes, ...games], 'list');
  const moveGames = games.length ? `; move the ${games.length} file(s) in changes/games/ up to changes/` : '';
  setHint(`This release has ${changes.length} change file(s) and needs at least a ${suggestedBump(changes)} bump${moveGames || '; nothing to fix'}.`);
}

function cmdCheck() {
  const all = [...readChanges(), ...readChanges({ games: true }), ...readChanges({ held: true })];
  const bad = printErrors(all);
  if (bad) {
    console.error(`${bad} change file(s) invalid. Format: AGENTS.md "Change files".`);
    exitWith(1, `${bad} change file(s) failed validation (listed above); fix them and rerun \`node scripts/changes.mjs check\`.`);
  }
  console.log(`${all.length} change files ok`);
  setHint(`All ${all.length} change files are valid; at release, run \`node scripts/changes.mjs audit\` next.`);
}

function cmdAudit() {
  let since = lastReleaseCommit();
  if (!since) {
    console.error('no release commit found in updater.json history');
    exitWith(1, 'The audit has no start point because no commit in the updater.json history is a release; check that updater.json is committed with a version, then rerun.');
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
  // %(trailers) reads only the last paragraph, so a "Changelog: none" line above a Co-Authored-By paragraph was missed; scan the whole body.
  const log = gitOr(['log', '--no-merges', '--format=%x1e%h%x1f%s%x1f%b%x1d', '--name-only', `${since}..HEAD`]);
  const missing = [];
  for (const block of log.split('\x1e').filter(Boolean)) {
    const [meta, filesPart = ''] = block.split('\x1d');
    const [hash, subject, body] = meta.split('\x1f');
    const files = filesPart.split('\n').map((f) => f.trim()).filter(Boolean);
    if (/^Changelog:\s*none\b/im.test(body || '')) continue;
    if (files.some((f) => f.startsWith(`${CHANGES_DIR}/`))) continue;
    if (files.some(isAppPath)) missing.push(`${hash} ${subject.slice(0, 100)}`);
  }
  console.log(`# app commits since ${since.slice(0, 8)} with no change file and no "${NONE_TRAILER}": ${missing.length}`);
  for (const m of missing) console.log(`- ${m}`);
  setHint(
    missing.length
      ? `${missing.length} app commit(s) above have no change file and no "${NONE_TRAILER}"; read each diff, then write its change file or tell Angel why it needs none.`
      : 'Every app commit since the last release has a change file or a Changelog: none trailer; the audit is clean.',
  );
}

function cmdNotes() {
  const changes = readChanges();
  exitOnInvalid(changes, 'notes');
  const v = shippingVersion();
  const out = `docs/agents/release/notes-${v}.json`;
  const additions = lines(changes, 'added').map((r) => r.line);
  const fixes = lines(changes, 'fixed').map((r) => r.line);
  const body = { notes: '', additions, fixes, groups: changeGroups(changes, additions, fixes) };
  writeFileSync(join(root, out), `${JSON.stringify(body, null, 2)}\n`, 'utf8');
  console.log(`wrote ${out}: ${additions.length} additions, ${fixes.length} fixes, ${body.groups.length} cards. Write the notes teaser there.`);
  setHint(`Wrote ${out}; fill its empty "notes" teaser next, then draft updater.json notes from it.`);
}

/** The Version tab draws the shipping release's cards from `groups` before its website page exists, so they must follow hand-edited lines. */
function cmdGroups() {
  const changes = readChanges();
  exitOnInvalid(changes, 'groups');
  const out = `docs/agents/release/notes-${shippingVersion()}.json`;
  const abs = join(root, out);
  if (!existsSync(abs)) exitWith(1, `${out} does not exist yet; run \`node scripts/changes.mjs notes\` first.`);
  const body = JSON.parse(readFileSync(abs, 'utf8'));
  body.groups = changeGroups(changes, body.additions ?? [], body.fixes ?? []);
  writeFileSync(abs, `${JSON.stringify(body, null, 2)}\n`, 'utf8');
  console.log(`regrouped ${out} into ${body.groups.length} cards`);
  setHint(`Regrouped ${out}; copy its groups into the updater.json notes body with the rest.`);
}

function archiveRows(changes, v) {
  return changes.flatMap((c) =>
    ['added', 'fixed'].flatMap((type) =>
      (c.data?.[type] ?? []).map((line) =>
        JSON.stringify({ v, type, ...splitLine(line), headline: c.data.headline, card: c.data.card, tag: c.data.tag, at: c.at, commit: c.commit }),
      ),
    ),
  );
}

function cmdArchive(v) {
  if (!/^\d+\.\d+\.\d+$/.test(v || '')) usage(1, `archive needs a version like 1.2.3, got "${v ?? ''}"`);
  let archived = 0;
  for (const [games, target] of [[false, ARCHIVE], [true, GAMES_ARCHIVE]]) {
    const changes = readChanges({ games });
    exitOnInvalid(changes, `archive ${v}`);
    if (!changes.length) continue;
    archived += changes.length;
    const abs = join(root, target);
    const existing = existsSync(abs) ? readFileSync(abs, 'utf8') : '';
    const lead = existing && !existing.endsWith('\n') ? '\n' : '';
    appendFileSync(abs, lead + archiveRows(changes, v).map((r) => `${r}\n`).join(''), 'utf8');
    for (const c of changes) unlinkSync(join(root, c.file));
    console.log(`archived ${changes.length} change files to ${target} as v${v}`);
  }
  const notes = join(root, `docs/agents/release/notes-${v}.json`);
  if (existsSync(notes)) unlinkSync(notes);
  setHint(
    archived
      ? `Archived ${archived} change file(s) as v${v}; commit the archive and the deleted change files with the release.`
      : `There were no change files to archive for v${v}; nothing changed.`,
  );
}

function cmdFind(words) {
  const q = words.join(' ').trim().toLowerCase();
  if (!q) usage(1, 'find needs some text to search for');
  let hits = 0;
  const released = existsSync(join(root, ARCHIVE)) ? readFileSync(join(root, ARCHIVE), 'utf8').split(/\r?\n/) : [];
  for (const row of released) {
    if (!row.toLowerCase().includes(q)) continue;
    console.log(row);
    hits++;
  }
  for (const { line, c } of [...lines(readChanges(), 'added'), ...lines(readChanges(), 'fixed')]) {
    if (!line.toLowerCase().includes(q)) continue;
    console.log(`unreleased: ${line}  [${c.file}]`);
    hits++;
  }
  setHint(
    hits
      ? `Found ${hits} released or unreleased line(s) mentioning "${q}" above.`
      : `No released or unreleased changelog line mentions "${q}"; try a shorter or different word.`,
  );
}

// The date moves only when the lines do, so a push that changes no notes leaves the file (and the site) alone.
function cmdUpcoming() {
  const changes = readChanges();
  exitOnInvalid(changes, 'upcoming');
  const abs = join(root, UPCOMING);
  const prev = existsSync(abs) ? JSON.parse(readFileSync(abs, 'utf8')) : null;
  const additions = lines(changes, 'added').map((r) => r.line);
  const fixes = lines(changes, 'fixed').map((r) => r.line);
  const body = { version: nextRelease(changes).version, additions, fixes, groups: changeGroups(changes, additions, fixes) };
  if (prev && JSON.stringify({ ...prev, updated: undefined }) === JSON.stringify(body)) {
    setHint(`${UPCOMING} already matches the change files; nothing to write.`);
    return;
  }
  const updated = siteCalendarDate();
  writeFileSync(abs, `${JSON.stringify({ ...body, updated }, null, 2)}\n`, 'utf8');
  console.log(`wrote ${UPCOMING}: ${body.additions.length} additions, ${body.fixes.length} fixes`);
  setHint(`Updated ${UPCOMING}; it goes out with the next commit and push.`);
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'list') cmdList();
else if (cmd === 'check') cmdCheck();
else if (cmd === 'audit') cmdAudit();
else if (cmd === 'notes') cmdNotes();
else if (cmd === 'groups') cmdGroups();
else if (cmd === 'archive') cmdArchive(rest[0]);
else if (cmd === 'find') cmdFind(rest);
else if (cmd === 'upcoming') cmdUpcoming();
else usage(cmd === '-h' || cmd === '--help' ? 0 : 1, cmd ? `"${cmd}" is not a changes.mjs command` : 'changes.mjs needs a command');
