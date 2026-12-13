/** Table, labels and index copy shared by the desktop and mobile compare routes. */

import { COMPARE_PAGES } from './compare/pages';
import type { CompareMark, CompareRow, ComparePageDef } from './compare/types';

export { COMPARE_PAGES };
export type { CompareCell, ComparePageDef } from './compare/types';

/** RuForge's column uses the desktop app's own charcoal palette (src/index.css). */
export const RUFORGE_BRAND = { color: '#fafaf9', ink: '#121212', bg: '#1a1a1a', head: '#242424', muted: '#c4c4c2' };

/** CSS variables both compare layouts read for the two app columns. */
export const compareVars = (page: { brandColor: string; brandInk: string }) =>
  `--cmp-ours: ${RUFORGE_BRAND.color}; --cmp-ours-ink: ${RUFORGE_BRAND.ink}; --cmp-ours-bg: ${RUFORGE_BRAND.bg}; --cmp-ours-head: ${RUFORGE_BRAND.head}; --cmp-ours-muted: ${RUFORGE_BRAND.muted}; --cmp-them: ${page.brandColor}; --cmp-them-ink: ${page.brandInk}; --cmp-them-muted: #d4d4d4`;


export function findComparePage(slug: string): ComparePageDef | undefined {
  return COMPARE_PAGES.find((p) => p.slug === slug);
}

export function compareHref(slug: string): string {
  return `/compare/${slug}`;
}

const MARK_SCORE: Record<CompareMark, number> = { yes: 2, some: 1, no: 0 };

export type CompareWinner = 'ruforge' | 'them' | null;

export interface CompareTableRow {
  row: CompareRow;
  winner: CompareWinner;
}

export interface CompareTableGroup {
  label: string;
  rows: CompareTableRow[];
}

/** Weighted for a YouTube downloader: getting videos (or songs) first, price and platform last. */
const GROUP_ORDER = [
  { label: 'Downloading', features: ['Works offline', 'Download songs', 'Sites', 'Playlists', 'Playlists and channels', 'Several downloads at once', 'Highest quality', 'Audio formats', 'Editor-friendly H.264 files', 'Subtitles', 'Download a clip or time range', 'Video clips', 'Signed-in downloads', 'Private and signed-in videos'] },
  { label: 'Listening', features: ['Your own music files', 'Catalog', 'Player', 'Synced lyrics', 'Crossfade', 'Equalizer', 'Playback speed', 'Discord status', 'Listening stats', 'Scrobbling', 'Listen together', 'Custom themes'] },
  { label: 'Watching and library', features: ['Video library and player', 'Library and player', 'Built-in player', 'Browse YouTube in the app', 'Chapters', 'SponsorBlock', 'Music mode', 'Interface'] },
  { label: 'Channels', features: ['Follow channels', 'Track channels', 'Channel subscriptions', 'Automatic downloads', 'Scheduled downloads', 'Livestream alerts'] },
  { label: 'Price, license and platforms', features: ['Price', 'Open source', 'Ads', 'Platforms', 'Portable build'] },
];

function winnerOf(row: CompareRow): CompareWinner {
  const diff = MARK_SCORE[row.ruforge.mark] - MARK_SCORE[row.them.mark];
  return diff > 0 ? 'ruforge' : diff < 0 ? 'them' : null;
}

const WIN_ORDER: Record<string, number> = { ruforge: 0, them: 1, none: 2 };

/** Plain "Yes" on both sides: nothing to compare, so it moves to the Both have line. */
const isTie = (r: CompareRow) =>
  r.ruforge.mark === 'yes' && r.them.mark === 'yes' && !r.ruforge.note && !r.them.note;

/** Rows grouped by topic, ties left out; inside a group, rows with a winner lead. */
export function compareTable(page: ComparePageDef): CompareTableGroup[] {
  const placed = new Set<string>();
  const groups = GROUP_ORDER.map((g) => {
    const rows = page.rows
      .filter((r) => g.features.includes(r.feature))
      .map((row) => {
        placed.add(row.feature);
        return { row, winner: winnerOf(row) };
      })
      .filter(({ row }) => !isTie(row))
      .sort((x, y) => WIN_ORDER[x.winner ?? 'none'] - WIN_ORDER[y.winner ?? 'none']);
    return { label: g.label, rows };
  }).filter((g) => g.rows.length > 0);
  const stray = page.rows.filter((r) => !placed.has(r.feature) && !isTie(r));
  if (stray.length) groups.push({ label: 'More', rows: stray.map((row) => ({ row, winner: winnerOf(row) })) });
  return groups;
}

/** Brand names lead some features and keep their capitals mid-sentence. */
const PROPER_NAME = /^(SponsorBlock|Discord|YouTube)\b/;

/** Feature names both apps share, lowercased for the Both have line. */
export function bothHave(page: ComparePageDef): string[] {
  return page.rows
    .filter(isTie)
    .map((r) => (PROPER_NAME.test(r.feature) ? r.feature : r.feature.charAt(0).toLowerCase() + r.feature.slice(1)));
}

/** The competitor home page is the first source link. */
export function compareSiteHref(page: ComparePageDef): string {
  return page.sources[0].href;
}

export function platformsOf(page: ComparePageDef): string {
  return page.rows.find((r) => r.feature === 'Platforms')?.them.note ?? '';
}

export function bestIf(items: string[]): string {
  const first = items[0] ?? '';
  return 'Best if ' + first.replace(/^You /, 'you ');
}

export function formatChecked(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export const COMPARE_INDEX = {
  metaTitle: 'Compare RuForge with other YouTube downloaders and music players',
  metaDescription:
    'How RuForge, a free and open-source yt-dlp GUI and offline music player for Windows, compares with Parabolic, Tartube, 4K Video Downloader, Stacher, Open Video Downloader, Media Downloader, YT-Forge, and Pear Desktop.',
  description: 'RuForge next to other apps people use to save YouTube videos and play music, and what each one does better.',
};
