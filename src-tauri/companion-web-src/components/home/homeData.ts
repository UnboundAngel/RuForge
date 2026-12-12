import { albumGroups, artistGroups, byRecent, isAudio, isVideo, longMixes } from "../../library";
import type { CompanionItem, HomeChip } from "../../types";

const QUICK_PICKS = 7;

export function buildHomeData(items: CompanionItem[], recentIds: string[], playsHere: (item: CompanionItem) => boolean) {
  const ok = items.filter(playsHere);
  const audio = byRecent(ok.filter(isAudio));
  const videos = byRecent(ok.filter(isVideo));
  const byId = new Map(ok.map((i) => [i.id, i]));
  const history = recentIds.map((id) => byId.get(id)).filter((i): i is CompanionItem => !!i);
  return {
    audio,
    videos,
    history,
    watched: history.filter(isVideo),
    artists: artistGroups(audio),
    albums: albumGroups(audio),
    mixes: longMixes(audio),
  };
}

export type HomeData = ReturnType<typeof buildHomeData>;

/** Recently played first, topped up with the newest downloads, so the hero is never empty on a fresh install. */
export function pickQuick(data: HomeData, chip: HomeChip): CompanionItem[] {
  const pool = chip === "all" ? [...data.audio, ...data.videos] : data.audio;
  const allowed = new Set(pool.map((i) => i.id));
  const seen = new Set<string>();
  const out: CompanionItem[] = [];
  for (const item of [...data.history, ...pool]) {
    if (out.length >= QUICK_PICKS) break;
    if (!allowed.has(item.id) || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}
