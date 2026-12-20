#!/usr/bin/env node
// Pins a BtbN linux64 LGPL ffmpeg build into website/public/tools-v2.json (platform "linux-x86_64").
// Dry run by default: downloads the upstream archive, checks it against BtbN's checksums.sha256 and
// prints the manifest entry. --write edits tools-v2.json; --upload also mirrors the archive to a
// tools-ffmpeg-<version> release of the public repo (BtbN prunes old autobuild tags) and points the
// entry at the mirror. Only the maintainer runs --upload.
import { createHash } from 'node:crypto';
import { copyFileSync, createWriteStream, mkdtempSync, readFileSync, rmSync, writeFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { failWith, setHint, useHints } from './agent-hint.mjs';

useHints();
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = join(root, 'website', 'public', 'tools-v2.json');
const UPSTREAM = 'https://github.com/BtbN/FFmpeg-Builds/releases/download';
const MIRROR_REPO = 'UnboundAngel/RuForge';
const MIRROR_ASSET = 'ffmpeg-linux64.tar.xz';
const PLATFORM = 'linux-x86_64';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, fallback) => {
  const at = args.indexOf(name);
  return at >= 0 && args[at + 1] ? args[at + 1] : fallback;
};
const upstreamTag = option('--tag', 'autobuild-2026-12-15-12-47');
const asset = option('--asset', 'ffmpeg-n8.1.4-24-ge1b5b997de-linux64-lgpl-8.1.tar.xz');
const upload = flag('--upload');
const write = flag('--write') || upload;

if (flag('--help')) {
  console.log(
    'Usage: node scripts/mirror-linux-ffmpeg.mjs [--tag <btbn-tag>] [--asset <name>] [--write] [--upload]\n' +
      'Dry run by default. --write updates website/public/tools-v2.json; --upload also mirrors to ' +
      `${MIRROR_REPO} (needs gh auth).`,
  );
  setHint('Run it without flags to dry-run the pinned build, then add --write (and --upload) to publish.');
  process.exit(0);
}

const match = /^ffmpeg-(n[\d.]+-\d+)-g[0-9a-f]+-linux64-lgpl-[\d.]+\.tar\.xz$/.exec(asset);
if (!match) failWith(`Unexpected asset name: ${asset}`, 'Pass the BtbN linux64 lgpl .tar.xz name with --asset.');
const version = match[1];
const folder = asset.replace(/\.tar\.xz$/, '');

async function download(url, dest) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) failWith(`${url} answered HTTP ${res.status}`, 'Check --tag and --asset against the BtbN release page.');
  const hash = createHash('sha256');
  const tap = async function* (src) {
    for await (const chunk of src) {
      hash.update(chunk);
      yield chunk;
    }
  };
  await pipeline(Readable.fromWeb(res.body), tap, createWriteStream(dest));
  return hash.digest('hex');
}

const work = mkdtempSync(join(tmpdir(), 'ruforge-ffmpeg-'));
try {
  const archive = join(work, asset);
  console.log(`Downloading ${asset} from BtbN ${upstreamTag}`);
  const sha256 = await download(`${UPSTREAM}/${upstreamTag}/${asset}`, archive);
  const sums = await (await fetch(`${UPSTREAM}/${upstreamTag}/checksums.sha256`, { redirect: 'follow' })).text();
  const listed = sums.split('\n').find((l) => l.trim().endsWith(` ${asset}`) || l.trim().endsWith(`*${asset}`));
  if (!listed) failWith(`checksums.sha256 has no line for ${asset}`, 'Check --tag and --asset against the BtbN release page.');
  if (listed.trim().split(/\s+/)[0].toLowerCase() !== sha256) {
    failWith(`SHA-256 mismatch: downloaded ${sha256}, upstream lists ${listed}`, 'Do not pin this archive; rerun, and investigate if it repeats.');
  }

  let url = `${UPSTREAM}/${upstreamTag}/${asset}`;
  if (upload) {
    const tag = `tools-ffmpeg-${version}`;
    const mirrored = join(work, MIRROR_ASSET);
    const gh = (...a) => spawnSync('gh', a, { stdio: 'inherit' }).status === 0;
    copyFileSync(archive, mirrored);
    const exists = spawnSync('gh', ['release', 'view', tag, '--repo', MIRROR_REPO], { stdio: 'ignore' }).status === 0;
    const ok = exists
      ? gh('release', 'upload', tag, mirrored, '--repo', MIRROR_REPO, '--clobber')
      : gh('release', 'create', tag, mirrored, '--repo', MIRROR_REPO, '--title', tag, '--notes', `Linux ffmpeg mirror of BtbN ${asset}`);
    if (!ok) failWith('gh could not publish the mirror', 'Run `gh auth status`, fix access to the public repo and rerun with --upload.');
    url = `https://github.com/${MIRROR_REPO}/releases/download/${tag}/${MIRROR_ASSET}`;
  }

  const entry = {
    version: `${version}-g${asset.match(/-g([0-9a-f]+)-/)[1]}`,
    url,
    sha256,
    archive: 'tar.xz',
    size: statSync(archive).size,
    ffmpegPath: `${folder}/bin/ffmpeg`,
    ffprobePath: `${folder}/bin/ffprobe`,
  };
  console.log(JSON.stringify({ [PLATFORM]: entry }, null, 2));

  if (write) {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8'));
    manifest.ffmpeg[PLATFORM] = entry;
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    setHint(`Updated tools-v2.json for ${PLATFORM}; review it, then run \`commit and push\` and deploy the website so ruforge.app/tools-v2.json matches.`);
  } else {
    setHint('Dry run only; rerun with --write to update tools-v2.json, or --write --upload to mirror the archive first.');
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
