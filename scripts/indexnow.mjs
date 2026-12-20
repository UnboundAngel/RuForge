#!/usr/bin/env node
/**
 * Tells Bing and the other IndexNow engines which ruforge.app pages changed.
 * Bing feeds ChatGPT search and Copilot, so a changed page can reach AI answers
 * without waiting for a crawl. Google does not read IndexNow.
 *
 * Reads the built site in website/dist, hashes each sitemap page's title,
 * description and visible text, and submits only the URLs that are new, whose
 * hash moved, or that left the sitemap since the last accepted submit. The
 * sitemap's lastmod is the build time, so it cannot say what changed.
 *
 * State lives in the git common dir (indexnow-state.json), so every worktree
 * shares one record: a fresh worktree once resent all 63 pages because its own
 * .cache was empty. With no state at all, the run saves a baseline and sends
 * nothing unless --all is passed.
 *
 * Usage:
 *   node scripts/indexnow.mjs            submit new, changed and removed pages
 *   node scripts/indexnow.mjs --build    build website/ first
 *   node scripts/indexnow.mjs --dry-run  list what would be sent
 *   node scripts/indexnow.mjs --all      with no saved state, send every page
 */
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exitWith, setHint, useHints } from './agent-hint.mjs';

useHints();
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const site = join(root, 'website');
const dist = join(site, 'dist');
const legacyStateName = join('.cache', 'indexnow.json');
const HOST = 'ruforge.app';
const ENDPOINT = 'https://api.indexnow.org/indexnow';
const KEY_WAIT_MS = 6 * 60_000;
const KEY_POLL_MS = 20_000;

const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');

function gitCommonDir() {
  try {
    const out = execSync('git rev-parse --git-common-dir', { cwd: root, encoding: 'utf8' }).trim();
    return resolve(root, out);
  } catch {
    return null;
  }
}

const commonDir = gitCommonDir();
const statePath = commonDir ? join(commonDir, 'indexnow-state.json') : join(root, legacyStateName);

function readKey() {
  const file = readdirSync(join(site, 'public')).find((f) => /^[0-9a-f]{32}\.txt$/.test(f));
  if (!file) throw new Error('no IndexNow key file (32 hex chars + .txt) in website/public');
  return file.slice(0, -4);
}

function sitemapUrls() {
  const xml = readFileSync(join(dist, 'sitemap-0.xml'), 'utf8');
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
}

function htmlFileFor(url) {
  const path = new URL(url).pathname.replace(/^\/+|\/+$/g, '');
  return join(dist, path, 'index.html');
}

/** Text a reader or a crawler sees; asset hashes in markup change on every style edit. */
function pageFingerprint(html) {
  const description = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '';
  const text = html
    .replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return createHash('sha256').update(`${description}\n${text}`).digest('hex');
}

function currentHashes() {
  const hashes = {};
  for (const url of sitemapUrls()) {
    const file = htmlFileFor(url);
    if (existsSync(file)) hashes[url] = pageFingerprint(readFileSync(file, 'utf8'));
  }
  return hashes;
}

/** Per-worktree files from before the shared state; the newest one is the best record of what Bing has. */
function newestLegacyState() {
  const candidates = [join(root, legacyStateName)];
  if (commonDir) candidates.push(join(dirname(commonDir), legacyStateName));
  const found = candidates.filter((p) => existsSync(p)).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return found[0] ?? null;
}

function readState() {
  const path = existsSync(statePath) ? statePath : newestLegacyState();
  return path ? JSON.parse(readFileSync(path, 'utf8')) : null;
}

function saveState(hashes) {
  mkdirSync(dirname(statePath), { recursive: true });
  writeFileSync(statePath, `${JSON.stringify(hashes, null, 2)}\n`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** IndexNow answers 403 until the key file is live, and a publish takes minutes to deploy. */
async function waitForLiveKey(key) {
  const deadline = Date.now() + KEY_WAIT_MS;
  while (Date.now() < deadline) {
    const res = await fetch(`https://${HOST}/${key}.txt`, { cache: 'no-store' }).catch(() => null);
    if (res?.ok && (await res.text()).trim() === key) return true;
    await sleep(KEY_POLL_MS);
  }
  return false;
}

async function submit(key, urlList) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: HOST, key, keyLocation: `https://${HOST}/${key}.txt`, urlList }),
  });
  return res.status;
}

async function main() {
  if (args.has('--build')) execSync('npm run build', { cwd: site, stdio: 'inherit' });
  if (!existsSync(join(dist, 'sitemap-0.xml'))) throw new Error('website/dist has no sitemap; build the website first');

  const key = readKey();
  const hashes = currentHashes();
  const previous = readState();
  if (!previous && !args.has('--all')) {
    if (!dryRun) saveState(hashes);
    setHint('No IndexNow state existed, so a baseline was saved and nothing was sent; later runs send only new, changed or removed pages.');
    return console.log(`indexnow: no saved state; ${dryRun ? 'would save' : 'saved'} a baseline of ${Object.keys(hashes).length} pages, sent nothing (--all sends them)`);
  }
  const known = previous ?? {};
  const changed = Object.keys(hashes).filter((url) => known[url] !== hashes[url]);
  // A page that left the sitemap now answers 404 or redirects; telling Bing drops it sooner than a recrawl.
  const removed = Object.keys(known).filter((url) => !(url in hashes));
  changed.push(...removed);

  if (!changed.length) {
    setHint('No ruforge.app page changed since the last accepted submit, so nothing was sent; nothing to do.');
    return console.log('indexnow: no page changed since the last submit');
  }
  console.log(`indexnow: ${changed.length} page(s), ${removed.length} of them removed\n  ${changed.join('\n  ')}`);
  if (dryRun) {
    setHint(`Dry run: ${changed.length} page(s) above would be sent; run without --dry-run after the site is deployed to submit them.`);
    return;
  }

  if (!(await waitForLiveKey(key))) {
    throw new Error(`key file https://${HOST}/${key}.txt is not live yet; run node scripts/indexnow.mjs again after the deploy`);
  }
  const status = await submit(key, changed);
  if (status !== 200 && status !== 202) throw new Error(`IndexNow answered ${status}; nothing saved, the next run resends`);

  saveState(hashes);
  console.log(`indexnow: sent to Bing (${status})`);
  setHint(`IndexNow accepted ${changed.length} changed page(s) and the hashes are saved; nothing else to do.`);
}

main().catch((err) => {
  console.error(`indexnow: ${err.message}`);
  exitWith(1, 'The IndexNow run did not finish and saved nothing, so the next run resends; fix the cause above (build website/ or wait for the deploy) and rerun `node scripts/indexnow.mjs`.');
});
