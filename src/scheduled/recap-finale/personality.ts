import type { ClockMatrix } from "@/lib/activityStats";
import { formatDurationShort } from "./formatRecap";

export type PersonalityResult = {
  label: string;
  blurb: string;
  rule: string;
};

const MIN_PLAY_SEC = 20 * 3600;
const MIN_DOWNLOADS = 25;

function nightShare(clock: ClockMatrix): number {
  let night = 0;
  let total = 0;
  for (const day of clock.cells) {
    day.forEach((cell, h) => {
      total += cell.value;
      if (h >= 22 || h < 6) night += cell.value;
    });
  }
  return total > 0 ? night / total : 0;
}

const hours = (sec: number) => Math.round(sec / 3600).toLocaleString("en-US");

/**
 * Picks the highest-scoring archetype from fixed rules (no randomness, no ML).
 * Tie-break order is the object key order below.
 */
export function derivePersonality(input: {
  downloads: number;
  downloadBytes: number;
  listenSec: number;
  watchSec: number;
  sponsorSec: number;
  bestStreak: number;
  clock: ClockMatrix;
}): PersonalityResult | null {
  const { downloads, downloadBytes, listenSec, watchSec, sponsorSec, bestStreak } = input;
  if (listenSec + watchSec < MIN_PLAY_SEC && downloads < MIN_DOWNLOADS) return null;

  const night = nightShare(input.clock);
  const scores: Record<string, number> = {
    collector: downloads / 40 + (downloadBytes > 50e9 ? 2 : 0),
    marathon: listenSec / (3600 * 120),
    binger: watchSec / (3600 * 80) + (watchSec >= MIN_PLAY_SEC && watchSec > listenSec * 1.4 ? 1.5 : 0),
    critic: sponsorSec / (3600 * 8),
    streaker: bestStreak / 14,
    nightOwl: night > 0.5 ? night * 3 : 0,
  };
  const [id, score] = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
  if (score <= 0) return null;

  const copy: Record<string, Omit<PersonalityResult, "rule">> = {
    collector: {
      label: "The Collector",
      blurb: `You downloaded ${downloads.toLocaleString("en-US")} files this year.`,
    },
    marathon: {
      label: "The Marathon Listener",
      blurb: `You listened for ${hours(listenSec)} hours this year.`,
    },
    binger: {
      label: "The Binge Watcher",
      blurb: `You watched ${hours(watchSec)} hours of video this year.`,
    },
    critic: {
      label: "The Skip Artist",
      blurb: `SponsorBlock skipped ${formatDurationShort(sponsorSec)} of sponsor segments for you.`,
    },
    streaker: {
      label: "The Daily Driver",
      blurb: `Your best streak was ${bestStreak} days in a row.`,
    },
    nightOwl: {
      label: "The Night Owl",
      blurb: `${Math.ceil(night * 100)}% of your play time was between 10 PM and 6 AM.`,
    },
  };

  return {
    ...copy[id],
    rule: `Highest score among archetypes (${Object.keys(scores).join(", ")}); winner=${id} score=${score.toFixed(2)}`,
  };
}
