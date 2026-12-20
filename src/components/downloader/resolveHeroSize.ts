import type { useDownloaderView } from "./useDownloaderView";

type Hero = { isPlaylist?: boolean; fileSizeBytes?: number | null } | null;

/** Size stat inputs for the hero: a single video, a playlist preview, or Queued downloads. */
export function resolveHeroSize(d: ReturnType<typeof useDownloaderView>, displayHero: Hero) {
  const displayHeroBytes =
    (d.batchQueueSize?.known ? d.batchQueueSize.bytes : null) ??
    (displayHero?.isPlaylist ? d.playlistHeroDisplayBytes : null);
  const queueSize = d.batchQueuePlaylistView ? d.batchQueueSize : null;
  // Playlist heroes show the running total while sizes are still arriving, and shimmer until it settles.
  const liveSize = displayHero?.isPlaylist && !d.batchQueuePlaylistView ? d.playlistSize : null;
  const sizeGrowing = queueSize
    ? queueSize.arriving
    : !!liveSize && (d.playlistListing || liveSize.known + liveSize.failed < liveSize.total);
  const heroBytes =
    liveSize && liveSize.known > 0
      ? liveSize.bytes
      : displayHero?.isPlaylist && displayHeroBytes != null
        ? displayHeroBytes
        : displayHero?.fileSizeBytes;
  return { heroBytes, sizeGrowing, queueSize, keptCount: liveSize?.total };
}
