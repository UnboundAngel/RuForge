#!/usr/bin/env node
/**
 * Read-only view of the app's library tags, for agents. Works with the app closed: it reads the same
 * files the app writes (app data `library-tags.json`, `settings.json`, `library-config.json`) and
 * resolves YouTube-keyed videos by walking the library folders for yt-dlp `.info.json` sidecars.
 *
 *   node scripts/dev/tags.mjs tags            tags with video counts
 *   node scripts/dev/tags.mjs tag <name|id>   file paths of that tag's videos
 *   add --json for machine output
 */
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { extname, join } from 'node:path';
import { exitWith, failWith, printJson, setHint, useHints } from '../agent-hint.mjs';

useHints();

const APP_DIR = join(process.env.APPDATA || join(homedir(), 'AppData', 'Roaming'), 'com.attic.ruforge');
const MEDIA_EXT = new Set(['.mp4', '.webm', '.mkv', '.mov', '.m4v', '.avi', '.m4a', '.mp3', '.opus', '.flac', '.ogg', '.wav', '.aac']);
const MAX_ENTRIES = 200_000;
const YT_ID = /^[A-Za-z0-9_-]{11}$/;

function readJson(name, fallback) {
  const p = join(APP_DIR, name);
  if (!existsSync(p)) return fallback;
  return JSON.parse(readFileSync(p, 'utf8'));
}

function loadTags() {
  const state = readJson('library-tags.json', { state: null }).state ?? { tags: [], videos: {} };
  const games = readJson('settings.json', {}).games ?? [];
  const tags = [
    ...games.map((g) => ({ id: `game:${g.id}`, name: g.name, kind: 'game' })),
    ...(state.tags ?? []).map((t) => ({ id: t.id, name: t.name, kind: 'plain' })),
  ];
  return { tags, videos: state.videos ?? {} };
}

function libraryRoots() {
  const c = readJson('library-config.json', {}).config ?? {};
  return [c.outputDir, c.internalVault, ...(c.extraScanDirs ?? [])].filter((d) => typeof d === 'string' && d && existsSync(d));
}

function ytIdFromInfo(path) {
  try {
    const j = JSON.parse(readFileSync(path, 'utf8'));
    if (typeof j.id === 'string' && YT_ID.test(j.id)) return j.id;
    const m = typeof j.webpage_url === 'string' && j.webpage_url.match(/[?&]v=([A-Za-z0-9_-]{11})|youtu\.be\/([A-Za-z0-9_-]{11})/);
    return m ? m[1] || m[2] : null;
  } catch {
    return null;
  }
}

/** Media file next to `<stem>.info.json` (or yt-dlp's `<stem>..info.json`). */
function mediaForStem(names, stem) {
  return names.find((n) => MEDIA_EXT.has(extname(n).toLowerCase()) && (n.slice(0, -extname(n).length) === stem || n.startsWith(`${stem}.`)));
}

/** Skips hidden entries and links; caps entries visited so a huge root cannot stall the walk. */
function indexYouTubeFiles(roots) {
  const byId = new Map();
  const stack = [...roots];
  let visited = 0;
  while (stack.length && visited < MAX_ENTRIES) {
    const dir = stack.pop();
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    visited += entries.length;
    const names = entries.filter((e) => e.isFile()).map((e) => e.name);
    for (const e of entries) {
      if (e.name.startsWith('.') || e.isSymbolicLink()) continue;
      if (e.isDirectory()) stack.push(join(dir, e.name));
      else if (e.name.endsWith('.info.json')) addInfo(byId, dir, names, e.name);
    }
  }
  return byId;
}

function addInfo(byId, dir, names, infoName) {
  const id = ytIdFromInfo(join(dir, infoName));
  const media = id && mediaForStem(names, infoName.replace(/\.?\.info\.json$/, ''));
  if (media && !byId.has(id)) byId.set(id, join(dir, media));
}

function findTag(tags, query) {
  const q = query.trim().toLowerCase();
  return tags.find((t) => t.id.toLowerCase() === q) ?? tags.find((t) => t.name.toLowerCase() === q);
}

function videosOf(videos, tagId) {
  return Object.entries(videos)
    .filter(([, refs]) => refs.some((r) => r.tagId === tagId))
    .map(([key, refs]) => ({ key, source: refs.find((r) => r.tagId === tagId).source }));
}

function resolveKey(key, ytIndex) {
  if (key.startsWith('path:')) {
    // Keys are lowercased; the native realpath gives back the casing on disk.
    try {
      return realpathSync.native(key.slice(5));
    } catch {
      return null;
    }
  }
  return ytIndex.get(key.slice(3)) ?? null;
}

function listTags(json) {
  const { tags, videos } = loadTags();
  const rows = tags.map((t) => ({ ...t, count: videosOf(videos, t.id).length }));
  const hint = rows.length
    ? `Found ${rows.length} tag(s); run \`node scripts/dev/tags.mjs tag <name>\` for one tag's file paths.`
    : `No tags found in ${APP_DIR}; tag videos in the app first, or check that this is the machine the app runs on.`;
  if (json) return printJson({ tags: rows }, hint);
  setHint(hint);
  if (!rows.length) return console.log('no tags');
  for (const r of rows) console.log(`${String(r.count).padStart(4)}  ${r.name}  (${r.id}${r.kind === 'game' ? ', game' : ''})`);
}

function showTag(query, json) {
  const { tags, videos } = loadTags();
  const tag = findTag(tags, query);
  if (!tag) {
    failWith(
      `no tag "${query}". Tags: ${tags.map((t) => t.name).join(', ') || 'none'}`,
      `No tag is named or has the id "${query}"; rerun with one of the names listed above, or \`node scripts/dev/tags.mjs tags\` to see them.`,
    );
  }
  const refs = videosOf(videos, tag.id);
  const ytIndex = refs.some((r) => r.key.startsWith('yt:')) ? indexYouTubeFiles(libraryRoots()) : new Map();
  const rows = refs.map((r) => ({ ...r, path: resolveKey(r.key, ytIndex) }));
  const missing = rows.filter((r) => !r.path).length;
  const gone = missing ? `; ${missing} are not on disk (moved, deleted, or their library folder is not scanned)` : '';
  const hint = `${rows.length} video(s) carry the tag ${tag.name}${gone}.`;
  if (json) return printJson({ tag, videos: rows }, hint);
  setHint(hint);
  for (const r of rows) console.log(r.path ?? `(not on disk) ${r.key}`);
  console.error(`${rows.length} video(s) tagged ${tag.name}${missing ? `, ${missing} not found on disk` : ''}`);
}

const args = process.argv.slice(2);
const json = args.includes('--json');
const [cmd, ...rest] = args.filter((a) => a !== '--json');
if (cmd === 'tags') listTags(json);
else if (cmd === 'tag' && rest.length) showTag(rest.join(' '), json);
else {
  console.log('usage: node scripts/dev/tags.mjs tags [--json]\n       node scripts/dev/tags.mjs tag <name|id> [--json]');
  exitWith(
    cmd ? 1 : 0,
    cmd
      ? `"${[cmd, ...rest].join(' ')}" is not a tags.mjs command; use \`tags\` or \`tag <name|id>\` as shown above.`
      : 'Printed usage; start with `node scripts/dev/tags.mjs tags` to list the tags.',
  );
}
