import { useEffect, useState } from "react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { getRecentHistory, type PlayHistoryEntry } from "../musicPlayHistory";
import { importLegacyListenDataIfNeeded } from "@/lib/musicListenLegacyImport";
import { refreshListenIntegrity } from "@/lib/musicListenIntegrity";
import { refreshListenSnapshot } from "@/lib/musicListenSnapshot";
import { readMusicMeta, ensureMusicMeta, type MusicMetaSidecar } from "@/lib/musicMeta";
import { flattenGalleryScanToMediaFiles } from "@/galleryScan";
import { isAudioOnlyPath } from "@/mediaKind";
import { formatListenDuration } from "../musicListenStats";
import { primaryArtist } from "../musicArtist";
import { musicTrackIdentityKey } from "../musicShelfDedup";

type ActiveTrackStats = {
  plays: number;
  lastPlayed: string;
  listenTime: string;
};

/** Recent play history plus sidecar meta and listen stats for the open song detail page. */
export function useMusicShellListenData(songPath: string | null, playingPath: string | null) {
  const [historyEntries, setHistoryEntries] = useState<PlayHistoryEntry[]>(() => getRecentHistory());
  const [activeTrackMeta, setActiveTrackMeta] = useState<MusicMetaSidecar | null>(null);
  const [activeTrackStats, setActiveTrackStats] = useState<ActiveTrackStats | null>(null);

  // Refresh history tab when playback changes (snapshot updated by listen session).
  useEffect(() => {
    if (!playingPath) return;
    void refreshListenSnapshot().then(() => setHistoryEntries(getRecentHistory()));
  }, [playingPath]);

  useEffect(() => {
    void importLegacyListenDataIfNeeded()
      .then(() => Promise.all([refreshListenIntegrity(), refreshListenSnapshot()]))
      .then(() => setHistoryEntries(getRecentHistory()));
  }, []);

  useEffect(() => {
    if (songPath === null) {
      setActiveTrackMeta(null);
      setActiveTrackStats(null);
      return;
    }

    const path = songPath;
    let cancelled = false;

    void (async () => {
      const meta = await readMusicMeta(path);
      if (cancelled) return;

      if (meta) {
        setActiveTrackMeta(meta);
      } else {
        setActiveTrackMeta(null);
        void ensureMusicMeta(path);
      }

      const snap = await refreshListenSnapshot();
      if (cancelled) return;

      const entries = useRuforgeStore.getState().entries;
      const file = flattenGalleryScanToMediaFiles(entries)
        .filter((f) => isAudioOnlyPath(f.path))
        .find((f) => f.path === path);

      const identityKey = file ? musicTrackIdentityKey(file, primaryArtist) : null;
      const statRow =
        snap.stats.find((s) => s.path === path)
        ?? (identityKey ? snap.stats.find((s) => s.identityKey === identityKey) : undefined);

      if (statRow) {
        setActiveTrackStats({
          plays: statRow.playCount,
          lastPlayed: new Date(statRow.lastPlayed).toLocaleDateString(undefined, {
            month: "long",
            day: "numeric",
            year: "numeric",
          }),
          listenTime: formatListenDuration(statRow.listenTimeSec),
        });
      } else {
        setActiveTrackStats(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [songPath]);

  return { historyEntries, activeTrackMeta, activeTrackStats };
}
