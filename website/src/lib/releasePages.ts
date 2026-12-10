import { AppWindow, Download, LibraryBig, Music, Play, Settings } from 'lucide-react';
import { YouTubeMark } from '../components/BrandMark';
import type { AreaIcon } from './releaseAreaIcons';
import type { ReleaseNoteLine } from './releaseNotes';
import type { RoadmapArea } from './roadmapFieldNotes';

interface ReleasePage {
  name: string;
  icon: AreaIcon;
  tone: RoadmapArea;
}

/** Where in the app a line lives. First match wins, so "Music downloads" lands in Music and "Settings Downloads" in Settings. */
const PAGES: [ReleasePage, string[]][] = [
  [{ name: 'Settings', icon: Settings, tone: 'Settings' }, ['setting', 'shortcut', 'discord', 'equalizer', 'appearance', 'accent', 'notification', 'privacy', 'telemetry', 'onboarding', 'tip']],
  [{ name: 'Music', icon: Music, tone: 'Music' }, ['music', 'lyric', 'liked', 'listen', 'crossfade']],
  [{ name: 'Player', icon: Play, tone: 'Player' }, ['player', 'playback', 'volume', 'sponsor', 'scrub', 'chapter', 'subtitle', 'comment', 'island', 'audio']],
  [{ name: 'Downloads', icon: Download, tone: 'Downloads' }, ['download', 'queue']],
  [{ name: 'Library', icon: LibraryBig, tone: 'Library' }, ['library', 'playlist', 'storage', 'cleanup', 'delete', 'media', 'export', 'thumbnail']],
  [{ name: 'YouTube', icon: YouTubeMark, tone: 'Browser' }, ['youtube', 'explore', 'channel', 'browser', 'creator', 'follow']],
];

const APP_PAGE: ReleasePage = { name: 'App', icon: AppWindow, tone: 'General' };

function releasePage(area: string | null): ReleasePage {
  if (!area) return APP_PAGE;
  const key = area.toLowerCase();
  return PAGES.find(([, words]) => words.some((word) => key.includes(word)))?.[0] ?? APP_PAGE;
}

export interface ReleasePageArea {
  /** Null when the line is about the page itself ("Settings: ..."), so it sits right under the page heading. */
  area: string | null;
  texts: string[];
}

export interface ReleasePageGroup {
  page: ReleasePage;
  count: number;
  areas: ReleasePageArea[];
}

const bySize = <T>(size: (item: T) => number) => (a: T, b: T) => size(b) - size(a);

/** Biggest page first, the page's own lines before its areas, then areas biggest first; ties keep the written order. */
export function groupByPage(lines: ReleaseNoteLine[]): ReleasePageGroup[] {
  const pages = new Map<string, { page: ReleasePage; areas: Map<string, ReleasePageArea> }>();
  for (const line of lines) {
    const page = releasePage(line.area);
    const entry = pages.get(page.name) ?? { page, areas: new Map() };
    const own = !line.area || line.area.toLowerCase() === page.name.toLowerCase();
    const key = own ? '' : line.area!.toLowerCase();
    const area = entry.areas.get(key) ?? { area: own ? null : line.area, texts: [] };
    // Under a heading the line starts a sentence, while the notes write it lowercase after "Area: ".
    area.texts.push(line.text.charAt(0).toUpperCase() + line.text.slice(1));
    entry.areas.set(key, area);
    pages.set(page.name, entry);
  }
  return [...pages.values()]
    .map(({ page, areas }) => {
      const list = [...areas.values()].sort(bySize((a) => (a.area ? a.texts.length : Number.MAX_SAFE_INTEGER)));
      return { page, areas: list, count: list.reduce((sum, a) => sum + a.texts.length, 0) };
    })
    .sort(bySize((group) => group.count));
}
