import { useCallback } from "react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import {
  buildDownloadJobOptions,
  patchDownloadJobOptionsForAudio,
  resolveDownloadOutputDir,
} from "@/downloadQueue";
import {
  sanitizePlaylistFolderName,
  isMusicYouTubePlaylistUrl,
  extractYouTubePlaylistId,
} from "@/youtubeUrl";
import type { MusicTrackInfo } from "@/lib/musicExploreTracks";
import {
  kickoffPlaylistDownloadSidecar,
  schedulePlaylistSidecarRootMetaBackfill,
  sidecarCoverNeedsHeal,
  sidecarTracksFromMusicTrackInfo,
  type PlaylistSidecarMetadata,
} from "@/lib/playlistDownloadSidecar";

export function useEnqueueExploreTracks() {
  const settings = useRuforgeStore((s) => s.settings);
  const outputDir = useRuforgeStore((s) => s.outputDir);
  const saveToInternal = useRuforgeStore((s) => s.saveToInternal);
  const internalVault = useRuforgeStore((s) => s.internalVault);
  const enqueueDownload = useRuforgeStore((s) => s.enqueueDownload);
  const releaseHeldDownloadJobs = useRuforgeStore((s) => s.releaseHeldDownloadJobs);
  const pumpDownloadQueue = useRuforgeStore((s) => s.pumpDownloadQueue);

  const buildAudioOpts = useCallback(() => {
    const dir = resolveDownloadOutputDir(saveToInternal, outputDir, internalVault);
    const base = buildDownloadJobOptions(settings, dir);
    return patchDownloadJobOptionsForAudio(base, true, settings);
  }, [settings, outputDir, saveToInternal, internalVault]);

  return useCallback((
    tracks: MusicTrackInfo[],
    playlistTitle?: string,
    listUrl?: string,
    sidecarMetadata?: PlaylistSidecarMetadata,
  ) => {
    const opts = buildAudioOpts();
    const realPlaylistBatch =
      tracks.length > 1 ||
      Boolean(listUrl && (isMusicYouTubePlaylistUrl(listUrl) || extractYouTubePlaylistId(listUrl)));
    const folderName =
      realPlaylistBatch && playlistTitle
        ? sanitizePlaylistFolderName(playlistTitle)
        : undefined;
    for (let i = 0; i < tracks.length; i++) {
      const track = tracks[i];
      enqueueDownload(
        track.url,
        { ...opts, playlistOutputFolder: folderName, playlistIndex: i + 1 },
        {
          title: track.title,
          approval: "held",
          snapshot: {
            title: track.title,
            thumbnail: track.thumbnail?.trim() ?? "",
            duration: track.duration ?? 0,
            isPlaylist: false,
          },
        },
      );
    }
    if (folderName && listUrl?.trim() && tracks.length > 0) {
      void kickoffPlaylistDownloadSidecar({
        outputDir: opts.outputDir,
        folderName,
        listUrl: listUrl.trim(),
        title: playlistTitle?.trim() || folderName,
        tracks: sidecarTracksFromMusicTrackInfo(tracks),
        metadata: sidecarMetadata,
      }).catch(() => {
        /* sidecar is best-effort */
      });
      if (sidecarCoverNeedsHeal(sidecarMetadata?.coverUrl)) {
        schedulePlaylistSidecarRootMetaBackfill({
          outputDir: opts.outputDir,
          folderName,
          listUrl: listUrl.trim(),
          browserCookies: settings.browserContext ?? null,
          cookieFile: settings.cookieFile ?? null,
          known: sidecarMetadata,
        });
      }
    }
    releaseHeldDownloadJobs();
    pumpDownloadQueue();
  }, [buildAudioOpts, enqueueDownload, pumpDownloadQueue, releaseHeldDownloadJobs, settings.browserContext, settings.cookieFile]);
}
