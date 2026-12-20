#!/usr/bin/env node
/**
 * Checks that ruforge.app serves the release in updater.json: header "Latest" badge, download
 * buttons, changelog, roadmap entries, roadmap next version (from STATE.md), and updater.json.
 *   node scripts/verify-website-release.mjs              one pass
 *   node scripts/verify-website-release.mjs --wait 600   retry until green or 600s pass
 * When updater.json lists Linux files, also downloads each and compares its sha256 (from the
 * `linux` block); without Linux entries that step is skipped with a message.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { exitWith, useHints } from './agent-hint.mjs';
import { linuxAssets, linuxContractProblems } from './linux-release-contract.mjs';
import { root } from './triggers/lib.mjs';

useHints();

const SITE = 'https://ruforge.app';
const argv = process.argv.slice(2);
const waitAt = argv.indexOf('--wait');
const waitSecs = waitAt >= 0 ? Number(argv[waitAt + 1]) || 0 : 0;

const localUpdater = JSON.parse(readFileSync(join(root, 'updater.json'), 'utf8'));
const version = localUpdater.version;
// Linux entries are optional until a Linux build ships; once local has them, live must too.
const linuxKeys = Object.keys(localUpdater.platforms ?? {}).filter((k) => k.startsWith('linux-'));
const state = readFileSync(join(root, 'STATE.md'), 'utf8');
const nextVersion = state.match(/^Shipping version:\s*(\d+\.\d+\.\d+)/m)?.[1]?.replace(/\.0$/, '') ?? null;
const roadmap = JSON.parse(readFileSync(join(root, 'website/src/content/roadmap.json'), 'utf8'));
const installer = `RuForge_${version}_x64-setup.exe`;

function decode(html) {
  return html
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

async function get(path) {
  const sep = path.includes('?') ? '&' : '?';
  const res = await fetch(`${SITE}${path}${sep}rfcheck=${Date.now()}`, { redirect: 'follow' });
  if (!res.ok) throw new Error(`${path} HTTP ${res.status}`);
  return res.text();
}

const linuxList = linuxAssets(localUpdater);
const sha256Seen = new Map();

async function remoteSha256(url) {
  if (sha256Seen.has(url)) return sha256Seen.get(url);
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const hash = createHash('sha256');
  for await (const chunk of res.body) hash.update(chunk);
  const hex = hash.digest('hex');
  sha256Seen.set(url, hex);
  return hex;
}

/** The release assets themselves, not the site: the GitHub URL must serve the file the checksum names. */
async function linuxAssetChecks(check) {
  if (!linuxList.length) {
    console.log('skip Linux assets: updater.json lists no Linux files for this release');
    return;
  }
  for (const a of linuxList) {
    const problems = linuxContractProblems(localUpdater);
    if (problems.length) {
      check(`Linux ${a.name} contract`, false, problems.join('; '));
      continue;
    }
    if (!a.sha256) {
      try {
        const res = await fetch(a.url, { method: 'HEAD', redirect: 'follow' });
        check(`Linux ${a.name} url`, res.ok, `HTTP ${res.status}, no sha256 in updater.json to compare`);
      } catch (e) {
        check(`Linux ${a.name} url`, false, String(e.message || e));
      }
      continue;
    }
    try {
      const got = await remoteSha256(a.url);
      check(`Linux ${a.name} sha256`, got === a.sha256, got === a.sha256 ? 'matches' : `served ${got.slice(0, 12)}..., expected ${a.sha256.slice(0, 12)}...`);
    } catch (e) {
      check(`Linux ${a.name} sha256`, false, String(e.message || e));
    }
  }
}

async function runChecks() {
  const results = [];
  const check = (name, ok, detail = '') => results.push({ name, ok, detail });

  try {
    const u = JSON.parse(await get('/updater.json'));
    check('updater.json version', u.version === version, `live ${u.version}`);
    for (const key of linuxKeys) {
      const live = u.platforms?.[key];
      check(`updater.json ${key}`, live?.url === localUpdater.platforms[key].url && (live?.signature?.length ?? 0) > 100, live ? 'live entry differs or signature short' : 'missing live');
    }
  } catch (e) {
    check('updater.json version', false, String(e.message || e));
  }

  try {
    const html = await get('/');
    const live = html.match(/site-header-version__number[^>]*>v([\d.]+)</)?.[1];
    check('Latest badge', live === version, `live ${live ?? 'missing'}`);
    const ld = html.match(/"softwareVersion":\s*"([\d.]+)"/)?.[1];
    check('JSON-LD softwareVersion', ld === undefined || ld === version, `live ${ld ?? 'not on page'}`);
  } catch (e) {
    check('Latest badge', false, String(e.message || e));
  }

  for (const path of ['/download', '/m/download']) {
    try {
      const html = await get(path);
      check(`${path} installer`, html.includes(installer), html.includes(installer) ? installer : 'installer name missing');
    } catch (e) {
      check(`${path} installer`, false, String(e.message || e));
    }
  }

  await linuxAssetChecks(check);

  try {
    const html = await get('/changelog');
    check('/changelog entry', html.includes(`v${version}`), `v${version}`);
  } catch (e) {
    check('/changelog entry', false, String(e.message || e));
  }

  for (const path of ['/roadmap', '/m/roadmap']) {
    try {
      const html = decode(await get(path));
      const liveNext = html.match(/"nextVersion":\[0,"([^"]*)"\]/)?.[1] ?? null;
      check(`${path} next version`, nextVersion === null || liveNext === nextVersion, `live ${liveNext ?? 'none'}, STATE ${nextVersion}`);
      const missing = roadmap.filter((r) => !html.includes(r.featureName)).map((r) => r.featureName);
      check(`${path} entries`, missing.length === 0, missing.length ? `missing: ${missing.join('; ')}` : `${roadmap.length} entries`);
    } catch (e) {
      check(`${path} roadmap`, false, String(e.message || e));
    }
  }

  return results;
}

const deadline = Date.now() + waitSecs * 1000;
let results;
for (;;) {
  results = await runChecks();
  if (results.every((r) => r.ok) || Date.now() >= deadline) break;
  console.log(`waiting for deploy: ${results.filter((r) => !r.ok).map((r) => r.name).join(', ')}`);
  await new Promise((r) => setTimeout(r, 20000));
}

for (const r of results) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}${r.detail ? ` (${r.detail})` : ''}`);
const failed = results.filter((r) => !r.ok).length;
console.log(failed ? `website check failed: ${failed} item(s)` : `website serves v${version}`);
const retry = waitSecs ? 'report the FAIL lines to Angel' : 'the deploy may still be running, so rerun with `--wait 600` before reporting the FAIL lines to Angel';
const unreachable = results.every((r) => r.ok || /fetch failed/i.test(r.detail));
let verdict = `ruforge.app serves v${version} on every checked page; the website side of the release is done.`;
if (failed && unreachable) {
  verdict = 'ruforge.app could not be reached at all (fetch failed), so this says nothing about the deploy; check the network or proxy and rerun.';
} else if (failed) {
  verdict = `ruforge.app does not fully serve v${version} yet (${failed} FAIL line(s) above); ${retry}.`;
}
exitWith(failed ? 1 : 0, verdict);
