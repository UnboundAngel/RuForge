// Builds the agent's vault from hand-picked items of the maintainer's real library, so shots show
// real covers, titles and sidecars. Music keeps its real audio (small); videos get a short still
// made from their own thumbnail, because the real files run to gigabytes.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';

const VIDEO_EXT = new Set(['.mp4', '.mkv', '.webm', '.mov', '.m4v']);
const THUMB_EXT = ['.jpg', '.webp', '.png'];
// Skips a stray full-size remux or audio track sitting next to the video; sidecars are far smaller.
const MAX_SIDECAR_BYTES = 8 * 1024 * 1024;
const STUB_SECONDS = 6;

export function readPicks(file) {
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, 'utf8'));
}

function findFfmpeg(repoRoot) {
  const bundled = join(repoRoot, 'src-tauri', 'binaries', 'ffmpeg-x86_64-pc-windows-msvc.exe');
  if (existsSync(bundled)) return bundled;
  return spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0 ? 'ffmpeg' : null;
}

// Not fs.cpSync: on Windows (Node 22) its recursive copy writes non-ASCII names as mojibake and then
// kills the process with exit 127 and no message, and library titles are full of dashes and emoji.
function copyTree(src, dest, keep = () => true) {
  mkdirSync(dest, { recursive: true });
  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const from = join(src, entry.name);
    if (!keep(entry, from)) continue;
    if (entry.isDirectory()) copyTree(from, join(dest, entry.name));
    else if (entry.isFile()) copyFileSync(from, join(dest, entry.name));
  }
}

const isSidecar = (entry, from) =>
  entry.isDirectory()
    ? entry.name === '.ruforge_thumbs'
    : !VIDEO_EXT.has(extname(entry.name).toLowerCase()) && statSync(from).size <= MAX_SIDECAR_BYTES;

function makeStillVideo(ffmpeg, thumb, out) {
  const args = [
    '-hide_banner', '-loglevel', 'error', '-y', '-loop', '1', '-i', thumb, '-t', String(STUB_SECONDS),
    '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p', '-r', '24',
    '-c:v', 'libx264', '-tune', 'stillimage', '-preset', 'veryfast', '-crf', '28', '-an', out,
  ];
  return spawnSync(ffmpeg, args, { stdio: ['ignore', 'ignore', 'pipe'] });
}

function addVideo(ctx, title) {
  const src = join(ctx.source, 'Videos', title);
  const dest = join(ctx.vault, 'Videos', title);
  const out = join(dest, `${title}.mp4`);
  if (existsSync(out)) return 'kept';
  const thumb = THUMB_EXT.map((e) => join(src, `${title}${e}`)).find(existsSync);
  if (!thumb) return 'missing';
  copyTree(src, dest, isSidecar);
  const run = makeStillVideo(ctx.ffmpeg, thumb, out);
  if (run.status !== 0) throw new Error(`ffmpeg failed for "${title}": ${run.stderr?.toString().trim()}`);
  return 'added';
}

function addFolder(ctx, kind, title) {
  const src = join(ctx.source, kind, title);
  const dest = join(ctx.vault, kind, title);
  if (existsSync(dest)) return 'kept';
  if (!existsSync(src)) return 'missing';
  copyTree(src, dest);
  return 'added';
}

/** Returns per-kind counts plus the picks the source library no longer has. */
export function buildVault({ picks, vault, repoRoot }) {
  if (!existsSync(picks.source)) throw new Error(`Pick source ${picks.source} does not exist.`);
  const ffmpeg = findFfmpeg(repoRoot);
  if (!ffmpeg) throw new Error('No ffmpeg found (src-tauri/binaries or PATH) to make the video stills.');
  const ctx = { source: picks.source, vault, ffmpeg };
  for (const kind of ['Videos', 'Music', 'Playlists']) mkdirSync(join(vault, kind), { recursive: true });
  const report = { added: 0, kept: 0, missing: [] };
  const tally = (title, result) => (result === 'missing' ? report.missing.push(title) : report[result]++);
  for (const t of picks.videos ?? []) tally(t, addVideo(ctx, t));
  for (const t of picks.music ?? []) tally(t, addFolder(ctx, 'Music', t));
  for (const t of picks.playlists ?? []) tally(t, addFolder(ctx, 'Playlists', t));
  return report;
}
