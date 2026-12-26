import type { CalendarDay, ClockMatrix, LongestBinge, TopRow } from "@/lib/activityStats";
import type { PersonalityResult } from "./personality";

export type SlideId =
  | "opener"
  | "first-song"
  | "listening"
  | "top-artist"
  | "top-songs"
  | "watching"
  | "games"
  | "downloads"
  | "biggest-day"
  | "calendar"
  | "hours"
  | "personality"
  | "share";

export type FirstSong = { key: string; label: string; ts: number };

export type RecapBundle = {
  year: number;
  firstSong: FirstSong | null;
  listenSec: number;
  watchSec: number;
  gameSec: number;
  downloads: number;
  downloadBytes: number;
  sponsorSec: number;
  topArtist: TopRow | null;
  /** At most 5, best first. */
  topTracks: TopRow[];
  /** Every played track, best first, to find the top artist's own favorite. */
  trackRanking?: TopRow[];
  /** Most watched, not most downloaded. */
  topChannel: TopRow | null;
  topGame: TopRow | null;
  longestGameSec: number;
  bestStreak: number;
  activeDays: number;
  calendar: CalendarDay[];
  /** Listening and watching combined. */
  clock: ClockMatrix;
  binge: LongestBinge | null;
  biggestDay: { date: string; downloads: number } | null;
  personality: PersonalityResult | null;
  /** Month (0-11) a slide's data starts in; present only when that is after January. */
  since: Partial<Record<SlideId, number>>;
};
