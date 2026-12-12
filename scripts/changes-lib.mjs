import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const CHANGES_DIR = 'docs/agents/release/changes';
const GAMES_CHANGES_DIR = `${CHANGES_DIR}/games`;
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

/** Problems with one change file's parsed contents; empty when it is valid. */
export function validateChange(data) {
  const errors = [];
  if (!data || typeof data !== 'object' || Array.isArray(data)) return ['is not a JSON object'];
  for (const key of Object.keys(data)) {
    if (!['bump', 'added', 'fixed'].includes(key)) errors.push(`unknown key "${key}"`);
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
export function readChanges({ games = false } = {}) {
  return listJson(games ? GAMES_CHANGES_DIR : CHANGES_DIR).map((file) => {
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
