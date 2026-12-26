#!/usr/bin/env node
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { exitWith, setHint, useHints } from './agent-hint.mjs';
import { ARCHIVE, changeGroups, readChanges } from './changes-lib.mjs';
import { siteCalendarDate } from './calendar-date.mjs';

useHints();
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const skipInstaller = args.includes('--skip-installer');
const skipBuild = args.includes('--skip-build');

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf-8'));
}

function releaseSlug(version) {
  return `v${version.replace(/\./g, '-')}`;
}

function releaseDate(pubDate) {
  const d = new Date(pubDate);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid updater.json pub_date: ${pubDate}`);
  }
  return siteCalendarDate(d);
}

function yamlQuote(value) {
  return JSON.stringify(String(value));
}

function yamlList(key, items) {
  if (!items.length) return `${key}: []`;
  return [`${key}:`, ...items.map((item) => `  - ${yamlQuote(item)}`)].join('\n');
}

function yamlGroups(groups) {
  if (!groups.length) return 'groups: []';
  const indent = (text) => text.split('\n').map((row) => `    ${row}`).join('\n');
  const rows = groups.map((g) =>
    [`  - headline: ${yamlQuote(g.headline)}`, `    tag: ${yamlQuote(g.tag)}`, indent(yamlList('additions', g.additions)), indent(yamlList('fixes', g.fixes))].join('\n'),
  );
  return ['groups:', ...rows].join('\n');
}

/** Change files still exist at release step 7; on a rerun after step 9 the archive rows for this version stand in. */
function releaseChanges(version) {
  const live = readChanges();
  if (live.length) return live;
  const archive = join(repoRoot, ARCHIVE);
  if (!existsSync(archive)) return [];
  const byHeadline = new Map();
  for (const row of readFileSync(archive, 'utf-8').split(/\r?\n/).filter(Boolean).map((r) => JSON.parse(r))) {
    if (row.v !== version || !row.headline) continue;
    if (!byHeadline.has(row.headline)) byHeadline.set(row.headline, { data: { headline: row.headline, card: row.card, tag: row.tag, added: [], fixed: [] } });
    byHeadline.get(row.headline).data[row.type].push(row.area ? `${row.area}: ${row.text}` : row.text);
  }
  return [...byHeadline.values()];
}

function parseUpdaterNotes(raw) {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{')) {
    throw new Error('updater.json notes must be structured JSON with additions and fixes arrays');
  }
  const parsed = JSON.parse(trimmed);
  const additions = Array.isArray(parsed.additions)
    ? parsed.additions.filter((x) => typeof x === 'string')
    : [];
  const fixes = Array.isArray(parsed.fixes)
    ? parsed.fixes.filter((x) => typeof x === 'string')
    : [];
  return { additions, fixes };
}

function writeReleaseMarkdown(version, date, additions, fixes, groups) {
  const slug = releaseSlug(version);
  const outPath = join(repoRoot, 'website', 'src', 'content', 'releases', `${slug}.md`);
  const frontmatter = [
    '---',
    `version: ${yamlQuote(version)}`,
    `date: ${date}`,
    yamlList('additions', additions),
    yamlList('fixes', fixes),
    yamlGroups(groups),
    '---',
    '',
  ].join('\n');
  writeFileSync(outPath, frontmatter, 'utf-8');
  return outPath;
}

function runPowerShell(scriptPath) {
  const result = spawnSync(
    'powershell',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath],
    { cwd: repoRoot, stdio: 'inherit' },
  );
  if (result.status !== 0) {
    if (result.error) console.error(`could not run powershell: ${result.error.message}`);
    exitWith(
      result.status ?? 1,
      'The release page is written but copying the installer failed (see above); on Windows build the signed installer first, or rerun with --skip-installer if the website does not need it.',
    );
  }
}

function runWebsiteBuild() {
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const result = spawnSync(npmCmd, ['run', 'build'], {
    cwd: join(repoRoot, 'website'),
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    exitWith(
      result.status ?? 1,
      'The release page is written but the website build failed (errors above); fix it and run `npm run build` in website/, or rerun this with --skip-build.',
    );
  }
}

const pkg = readJson(join(repoRoot, 'package.json'));
const updater = readJson(join(repoRoot, 'updater.json'));
const shippedVersion = updater.version;

if (pkg.version !== shippedVersion) {
  console.warn(
    `package.json=${pkg.version} differs from shipped updater.json=${shippedVersion}; using updater.json for website release sync.`,
  );
}

const { additions, fixes } = parseUpdaterNotes(updater.notes);
const date = releaseDate(updater.pub_date);
const groups = changeGroups(releaseChanges(shippedVersion), additions, fixes);
const outPath = writeReleaseMarkdown(shippedVersion, date, additions, fixes, groups);
console.log(`Wrote ${outPath}`);

// The download page links the VirusTotal report for this hash; the updater plugin ignores the field.
function recordWindowsSha256(version) {
  const installer = join(repoRoot, 'src-tauri', 'target', 'release', 'bundle', 'nsis', `RuForge_${version}_x64-setup.exe`);
  if (!existsSync(installer)) {
    console.warn(`No ${installer}; updater.json windows.sha256 left as is, so the VirusTotal link may point at an older installer.`);
    return;
  }
  const updaterPath = join(repoRoot, 'updater.json');
  const raw = readFileSync(updaterPath, 'utf-8');
  const data = JSON.parse(raw);
  data.windows = { sha256: createHash('sha256').update(readFileSync(installer)).digest('hex') };
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  writeFileSync(updaterPath, `${JSON.stringify(data, null, 2).replace(/\n/g, eol)}${eol}`, 'utf-8');
  console.log(`Recorded windows.sha256 ${data.windows.sha256} in updater.json`);
}

if (!skipInstaller) {
  recordWindowsSha256(shippedVersion);
  const copyScript = join(repoRoot, 'website', 'scripts', 'copy-installer-for-website.ps1');
  runPowerShell(copyScript);
} else {
  console.log('Skipped installer copy (--skip-installer)');
}

if (!skipBuild) {
  console.log('Running website build...');
  runWebsiteBuild();
} else {
  console.log('Skipped website build (--skip-build)');
}

console.log('Website release sync complete.');
setHint(`The website now carries the v${shippedVersion} release page${skipBuild ? ' (build skipped)' : ' and builds'}; commit it with the release, then publish the website when Angel says so.`);
