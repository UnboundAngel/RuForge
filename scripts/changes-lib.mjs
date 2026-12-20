import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const CHANGES_DIR = 'docs/agents/release/changes';
const GAMES_CHANGES_DIR = `${CHANGES_DIR}/games`;
// Linux lines wait here until the Linux release gate in STATE.md passes; notes, upcoming and archive skip them.
const HELD_LINUX_DIR = `${CHANGES_DIR}/held/linux`;
export const ARCHIVE = 'docs/agents/release/shipped.jsonl';
export const GAMES_ARCHIVE = 'docs/agents/release/shipped-games.jsonl';
export const NONE_TRAILER = 'Changelog: none';

const APP_PREFIXES = ['src/', 'src-tauri/src/', 'src-tauri/capabilities/', 'src-tauri/tauri.conf.json'];
const NOT_APP = /(\.test\.[cm]?[jt]sx?|\.md)$|\/__tests__\/|\/test-harness\//;

export function git(args, opts = {}) {
  return execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...opts,
  }).trim();
}

export function gitOr(args, fallback = '') {
  try {
    return git(args);
  } catch {
    return fallback;
  }
}

export function isAppPath(file) {
  return APP_PREFIXES.some((p) => file.startsWith(p)) && !NOT_APP.test(file);
}

export function isChangeFile(file) {
  return file.startsWith(`${CHANGES_DIR}/`) && file.endsWith('.json');
}

export function shippingVersion() {
  const m = readFileSync(join(root, 'STATE.md'), 'utf8').match(/^Shipping version:\s*(\d+\.\d+\.\d+)/m);
  if (!m) throw new Error('Could not parse Shipping version from STATE.md');
  return m[1];
}

/** The commit that signed the last public release: the newest one that changed the updater signature. */
export function lastReleaseCommit() {
  return gitOr(['log', '-1', '--format=%H', '-G"signature"', '--', 'updater.json']) || null;
}

const LINE_RE = /^([A-Z][^:]{0,40}): (\S.*)$/;
const LINE_RULES = [
  [/[\u2013\u2014]/, 'has an emdash or en dash'],
  [/\.$/, 'ends with a period'],
  [/`|\b[\w-]+\.(tsx?|rs|mjs|json|css)\b|\bsrc\//, 'names a file or code'],
  [/\bshorts\b/i, 'mentions Shorts'],
];

/** "look" is what you see and touch; "under-the-hood" is how it works behind that. The website filters on these. */
const CHANGE_TAGS = ['look', 'under-the-hood'];
const HEADLINE_MAX = 48;

function titleErrors(key, title) {
  if (title.length > HEADLINE_MAX) return [`${key} is over ${HEADLINE_MAX} characters`];
  return LINE_RULES.filter(([re]) => re.test(title)).map(([, why]) => `${key} ${why}`);
}

/**
 * The headline titles the change on the website changelog, so it reads like a short title, not a line. An optional
 * "card" is a shared title: files with the same card and tag land on one card together.
 */
function headlineErrors({ headline, tag, card }) {
  const errors = [];
  if (typeof headline !== 'string' || !headline.trim()) errors.push('needs a "headline", a short title like "Tags get their own look"');
  else errors.push(...titleErrors('headline', headline));
  if (card !== undefined) {
    if (typeof card !== 'string' || !card.trim()) errors.push('card must be a short title like "Your Library sidebar"');
    else errors.push(...titleErrors('card', card));
  }
  if (!CHANGE_TAGS.includes(tag)) errors.push(`tag must be ${CHANGE_TAGS.map((t) => `"${t}"`).join(' or ')}`);
  return errors;
}

/** Problems with one change file's parsed contents; empty when it is valid. */
export function validateChange(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return ['is not a JSON object'];
  const errors = headlineErrors(data);
  for (const key of Object.keys(data)) {
    if (!['headline', 'card', 'tag', 'bump', 'added', 'fixed'].includes(key)) errors.push(`unknown key "${key}"`);
  }
  if (data.bump !== 'minor' && data.bump !== 'patch') errors.push('bump must be "minor" or "patch"');
  let lines = 0;
  for (const kind of ['added', 'fixed']) {
    if (data[kind] === undefined) continue;
    if (!Array.isArray(data[kind])) {
      errors.push(`${kind} must be an array`);
      continue;
    }
    for (const line of data[kind]) {
      lines += 1;
      if (typeof line !== 'string' || !LINE_RE.test(line)) {
        errors.push(`${kind} line is not "Area: sentence": ${JSON.stringify(line)}`);
        continue;
      }
      for (const [re, why] of LINE_RULES) if (re.test(line)) errors.push(`${kind} line ${why}: ${line}`);
    }
  }
  if (!lines) errors.push('has no added or fixed lines');
  return errors;
}

function listJson(dir) {
  const abs = join(root, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs, { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.endsWith('.json'))
    .map((d) => `${dir}/${d.name}`)
    .sort();
}

function parseFile(file) {
  try {
    return { data: JSON.parse(readFileSync(join(root, file), 'utf8')), errors: [] };
  } catch (err) {
    return { data: null, errors: [`does not parse: ${err.message}`] };
  }
}

/** Every change file on disk, with its validation errors and the commit that added it. */
export function readChanges({ games = false, held = false } = {}) {
  const dir = held ? HELD_LINUX_DIR : games ? GAMES_CHANGES_DIR : CHANGES_DIR;
  return listJson(dir).map((file) => {
    const parsed = parseFile(file);
    const errors = parsed.errors.length ? parsed.errors : validateChange(parsed.data);
    const added = gitOr(['log', '--diff-filter=A', '--format=%h %as', '--', file]).split('\n').pop() || '';
    const [commit = '', at = ''] = added.split(' ');
    return { file, data: parsed.data, errors, commit, at };
  });
}

export function splitLine(line) {
  const m = LINE_RE.exec(line);
  return m ? { area: m[1], text: m[2] } : { area: '', text: line };
}

const newGroup = (headline, tag) => ({ headline, tag, additions: [], fixes: [] });

/** A line no change file holds (edited at release) joins the card named after its area, made if no file has it. */
function looseGroup(line, kind, byCard, groups) {
  const headline = splitLine(line).area || 'More changes';
  const key = `${kind === 'additions' ? 'look' : 'under-the-hood'}\n${headline}`;
  if (!byCard.has(key)) {
    const group = newGroup(headline, kind === 'additions' ? 'look' : 'under-the-hood');
    byCard.set(key, group);
    groups.push(group);
  }
  return byCard.get(key);
}

/**
 * One group per card for the website changelog: a change file's own headline, or the "card" it shares with related
 * files of the same tag. Biggest first. Only the lines passed in appear, so lines dropped at release stay dropped.
 */
export function changeGroups(changes, additions, fixes) {
  const groups = [];
  const byCard = new Map();
  const byLine = new Map();
  for (const { data } of changes) {
    if (!data?.headline) continue;
    const headline = data.card || data.headline;
    const key = `${data.tag}\n${headline}`;
    if (!byCard.has(key)) {
      byCard.set(key, newGroup(headline, data.tag));
      groups.push(byCard.get(key));
    }
    const group = byCard.get(key);
    for (const line of [...(data.added ?? []), ...(data.fixed ?? [])]) byLine.set(line, group);
  }
  for (const [kind, list] of [['additions', additions], ['fixes', fixes]]) {
    for (const line of list) (byLine.get(line) ?? looseGroup(line, kind, byCard, groups))[kind].push(line);
  }
  const size = (g) => g.additions.length + g.fixes.length;
  return groups.filter(size).sort((a, b) => size(b) - size(a));
}
