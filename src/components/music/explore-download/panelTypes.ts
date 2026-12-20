import type {
  MusicBrowseResult,
  MusicTrackInfo,
} from "@/lib/musicExploreTracks";
import type { PlaylistSidecarMetadata } from "@/lib/playlistDownloadSidecar";

export type Phase =
  | { kind: "idle" }
  | { kind: "loading"; url: string }
  | { kind: "error"; message: string }
  | { kind: "browse"; result: MusicBrowseResult; url: string }
  | {
      kind: "playlist";
      playlistTitle: string;
      playlistUrl: string;
      items: MusicTrackInfo[];
      /** Total items fetched from the backend so far (does not decrease when items are removed after completion). */
      fetchedCount: number;
      visibleCount: number;
      hasMore: boolean;
      total: number | null;
      loadingMore: boolean;
      sidecarMetadata?: PlaylistSidecarMetadata;
    };
