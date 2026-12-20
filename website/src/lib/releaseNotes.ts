interface ReleaseNoteLine {
  area: string | null;
  text: string;
}

/** Newer notes lead with `Area: sentence.`; older ones are plain sentences. */
function splitReleaseNote(line: string): ReleaseNoteLine {
  const match = line.match(/^([A-Z][A-Za-z0-9 /&+'’-]{1,23}):\s+(.+)$/s);
  if (!match) return { area: null, text: line };
  return { area: match[1], text: match[2] };
}

export const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const SETTINGS_PATH =/Settings(?: &gt; [A-Z][\w/]*(?: [A-Z][\w/]*)*)+/g;

/** Escaped HTML with every "Settings > Page > Section" path in bold, so readers spot where to look. */
export function releaseTextHtml(text: string): string {
  return escapeHtml(text).replace(SETTINGS_PATH, (path) => `<strong class="release-path">${path}</strong>`);
}

interface ReleaseChange extends ReleaseNoteLine {
  kind: 'add' | 'fix';
}

export const CHANGE_TAGS = ['look', 'under-the-hood'] as const;
export type ChangeTag = (typeof CHANGE_TAGS)[number];
export const CHANGE_TAG_LABEL: Record<ChangeTag, string> = { look: 'front end', 'under-the-hood': 'back end' };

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
