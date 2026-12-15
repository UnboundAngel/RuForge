import type { RoadmapArea } from './roadmapFieldNotes';

export interface ReleaseNoteLine {
  area: string | null;
  group: RoadmapArea | null;
  text: string;
}

/** First match wins, so the more specific keywords come first. */
const AREA_KEYWORDS: [RoadmapArea, string[]][] = [
  ['Browser', ['youtube', 'explore', 'browser', 'discord', 'channel', 'webview']],
  ['Downloads', ['download', 'queue', 'yt-dlp', 'ffmpeg']],
  ['Library', ['library', 'playlist', 'liked', 'delete', 'media', 'gallery', 'thumbnail', 'storage', 'cleanup', 'export']],
  ['Player', ['player', 'playback', 'music', 'lyric', 'chapter', 'subtitle', 'sponsor', 'volume', 'island', 'audio', 'crossfade', 'scrub', 'comment', 'listen']],
  ['Performance', ['perf', 'update', 'install', 'startup', 'cache', 'crash', 'debug', 'telemetry', 'boot', 'splash']],
  ['Settings', ['setting', 'appearance', 'accent', 'chrome', 'window', 'radial', 'navigation', 'title', 'notification', 'tip', 'onboarding']],
];

function areaGroup(area: string): RoadmapArea | null {
  const key = area.toLowerCase();
  return AREA_KEYWORDS.find(([, words]) => words.some((word) => key.includes(word)))?.[0] ?? null;
}

/** Newer notes lead with `Area: sentence.`; older ones are plain sentences. */
export function splitReleaseNote(line: string): ReleaseNoteLine {
  const match = line.match(/^([A-Z][A-Za-z0-9 /&+-]{1,23}):\s+(.+)$/s);
  if (!match) return { area: null, group: null, text: line };
  return { area: match[1], group: areaGroup(match[1]), text: match[2] };
}

export const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const SETTINGS_PATH =/Settings(?: &gt; [A-Z][\w/]*(?: [A-Z][\w/]*)*)+/g;

/** Escaped HTML with every "Settings > Page > Section" path in bold, so readers spot where to look. */
export function releaseTextHtml(text: string): string {
  return escapeHtml(text).replace(SETTINGS_PATH, (path) => `<strong class="release-path">${path}</strong>`);
}

export interface ReleaseChange extends ReleaseNoteLine {
  kind: 'add' | 'fix';
}

export interface ReleaseAreaGroup {
  area: string | null;
  group: RoadmapArea | null;
  changes: ReleaseChange[];
}

export const CHANGE_TAGS = ['look', 'under-the-hood'] as const;
export type ChangeTag = (typeof CHANGE_TAGS)[number];
export const CHANGE_TAG_LABEL: Record<ChangeTag, string> = { look: 'look', 'under-the-hood': 'under the hood' };

/** One change file's card: written by `node scripts/changes.mjs upcoming` and the release sync, never by hand. */
export interface ReleaseGroup {
  headline: string;
  tag: ChangeTag;
  additions: string[];
  fixes: string[];
}

export function toReleaseChanges(additions: string[], fixes: string[]): ReleaseChange[] {
  return [
    ...additions.map((line) => ({ ...splitReleaseNote(line), kind: 'add' as const })),
    ...fixes.map((line) => ({ ...splitReleaseNote(line), kind: 'fix' as const })),
  ];
}

/** Additions and fixes merged per area, biggest area first; lines with no area stay on their own. */
export function groupChangesByArea(additions: string[], fixes: string[]): ReleaseAreaGroup[] {
  const changes = toReleaseChanges(additions, fixes);
  const byArea = new Map<string, ReleaseAreaGroup>();
  const groups: ReleaseAreaGroup[] = [];
  for (const change of changes) {
    const existing = change.area ? byArea.get(change.area) : undefined;
    if (existing) {
      existing.changes.push(change);
      continue;
    }
    const created = { area: change.area, group: change.group, changes: [change] };
    if (change.area) byArea.set(change.area, created);
    groups.push(created);
  }
  return groups
    .map((group, order) => ({ group, order }))
    .sort((a, b) => b.group.changes.length - a.group.changes.length || a.order - b.order)
    .map(({ group }) => group);
}

export function releaseAnchor(version: string): string {
  return `v${version.replace(/\./g, '-')}`;
}

/** Newest first. Same-day releases fall back to numeric version order. */
export function compareReleasesNewestFirst(
  a: { date: Date; version: string },
  b: { date: Date; version: string },
): number {
  const byDate = b.date.getTime() - a.date.getTime();
  if (byDate !== 0) return byDate;
  return b.version.localeCompare(a.version, 'en', { numeric: true });
}
