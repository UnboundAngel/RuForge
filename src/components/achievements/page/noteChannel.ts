import { useEffect, useState } from "react";
import { channelAvatarPath } from "@/components/library/channelAvatarPath";
import { flattenGalleryScanToMediaFiles } from "@/galleryScan";
import { statsTop, type TopRow } from "@/lib/activityStats";
import { bestCoverPath } from "@/mediaKind";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { clipNoteName, sampleImageColor } from "./notePlaylist";

/** Where a note names the channel or artist the user spent the most time on. */
export const CHANNEL_TOKEN = "[channel]";
const FALLBACK_NAME = "something";
// Artists rank by plays, so fetch enough of them to find the one with the most listening time.
const ARTIST_POOL = 50;

export type NoteChannel = { name: string; color: string | null };

const seconds = (row: TopRow) => row.seconds?.value ?? 0;
const named = (row: TopRow) => row.label.trim() !== "" && row.key !== "unknown";
const nameKey = (name: string) => name.trim().toLowerCase();

async function topByTime(): Promise<string | null> {
  const [watched, artists] = await Promise.all([
    statsTop("watching", "channel", "all", 3).catch(() => [] as TopRow[]),
    statsTop("music", "artist", "all", ARTIST_POOL).catch(() => [] as TopRow[]),
  ]);
  const best = [...watched, ...artists].filter(named).reduce<TopRow | null>((top, row) => (!top || seconds(row) > seconds(top) ? row : top), null);
  return best && seconds(best) > 0 ? best.label.trim() : null;
}

/** The channel's avatar when a downloaded video names its id, else the cover of the first file by that channel or artist. */
async function imageFor(name: string, entries: unknown): Promise<string | null> {
  const key = nameKey(name);
  const files = flattenGalleryScanToMediaFiles(entries);
  const byChannel = files.find((f) => f.youtube?.channelId && f.youtube.channel && nameKey(f.youtube.channel) === key);
  if (byChannel?.youtube?.channelId) {
    const avatar = await channelAvatarPath(byChannel.youtube.channelId);
    if (avatar) return avatar;
  }
  const byName = files.find((f) => [f.youtube?.channel, f.canonicalArtist, f.artist].some((n) => n && nameKey(n) === key));
  return byName ? bestCoverPath(byName) : null;
}

/**
 * Whichever the user gave more time: their most watched channel or their most listened artist. The name is written
 * in a color sampled from its avatar or cover. Off (null) for every card whose note does not name a channel.
 */
export function useNoteChannel(active: boolean): NoteChannel | null {
  const [found, setFound] = useState<NoteChannel | null>(null);
  useEffect(() => {
    setFound(null);
    if (!active) return;
    let live = true;
    void (async () => {
      const name = await topByTime();
      if (!live) return;
      if (!name) {
        setFound({ name: FALLBACK_NAME, color: null });
        return;
      }
      setFound({ name: clipNoteName(name), color: null });
      const image = await imageFor(name, useRuforgeStore.getState().entries);
      const color = image ? await sampleImageColor(image) : null;
      if (live && color) setFound({ name: clipNoteName(name), color });
    })();
    return () => {
      live = false;
    };
  }, [active]);
  return active ? found : null;
}
