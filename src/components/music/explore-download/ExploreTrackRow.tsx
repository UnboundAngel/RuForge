import { motion } from "framer-motion";
import { Download, HardDrive, Loader2 } from "lucide-react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import {
  isActiveMusicExploreDownloadUi,
  type MusicExploreTrackDownloadUi,
} from "@/lib/musicExploreDownloadStatus";
import { NOT_ENOUGH_STORAGE_LABEL } from "@/storageFit";
import { formatDuration } from "@/components/downloader/downloaderFormat";
import type { MusicTrackInfo } from "@/lib/musicExploreTracks";
import { cn } from "@/lib/utils";

export function ExploreTrackRow({
  track,
  index,
  selected,
  downloadUi,
  animDelay,
  onRowClick,
  onDownload,
}: {
  track: MusicTrackInfo;
  index: number;
  selected: boolean;
  downloadUi: MusicExploreTrackDownloadUi;
  animDelay: number;
  onRowClick: (shiftKey: boolean) => void;
  onDownload: () => void;
}) {
  const downloading = isActiveMusicExploreDownloadUi(downloadUi);
  const failed = downloadUi === "failed";
  const noStorage = downloadUi === "no_storage";
  const saveToInternal = useRuforgeStore((s) => s.saveToInternal);
  const openAuthorizeCleanupModal = useRuforgeStore((s) => s.openAuthorizeCleanupModal);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -10, transition: { duration: 0.2 } }}
      transition={{ duration: 0.18, delay: animDelay, ease: "easeOut" }}
      role="button"
      tabIndex={-1}
      onClick={(e) => onRowClick(e.shiftKey)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onRowClick(e.shiftKey);
        }
      }}
      className="rf-music-explore-track-row group flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer transition-colors outline-none focus:outline-none"
      style={{
        background: selected
          ? "rgb(255 0 51 / 0.14)"
          : downloading
            ? "rgb(255 0 51 / 0.08)"
            : "transparent",
        boxShadow: selected ? "inset 3px 0 0 var(--music-accent)" : "none",
      }}
      onMouseEnter={(e) => {
        if (!selected && !downloading) {
          (e.currentTarget as HTMLElement).style.background = "var(--music-surface-raised)";
        }
      }}
      onMouseLeave={(e) => {
        if (!selected && !downloading) {
          (e.currentTarget as HTMLElement).style.background = "transparent";
        }
      }}
    >
      <span
        className="w-4 h-4 rounded border shrink-0 flex items-center justify-center pointer-events-none"
        style={{
          borderColor: selected ? "var(--music-accent)" : "var(--music-border)",
          background: selected ? "var(--music-accent)" : "transparent",
        }}
        aria-hidden
      >
        {selected && (
          <svg width="8" height="8" viewBox="0 0 12 12" fill="white">
            <path d="M2 6l3 3 5-5" stroke="white" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      {track.thumbnail ? (
        <img
          src={track.thumbnail}
          alt=""
          className="w-7 h-7 rounded object-cover shrink-0 pointer-events-none"
          style={{ borderRadius: "var(--music-card-radius)" }}
        />
      ) : (
        <div
          className="w-7 h-7 rounded shrink-0 flex items-center justify-center pointer-events-none"
          style={{ borderRadius: "var(--music-card-radius)", background: "var(--music-surface-raised)", color: "var(--music-text-muted)" }}
        >
          <span className="text-[9px]">{index + 1}</span>
        </div>
      )}
      <div className="flex-1 min-w-0 pointer-events-none">
        <div className="text-[11px] font-medium truncate" style={{ color: "var(--music-text-primary)" }}>{track.title}</div>
        {(track.artist || track.album) && (
          <div className="text-[9px] truncate mt-0.5" style={{ color: "var(--music-text-secondary)" }}>
            {[track.artist, track.album].filter(Boolean).join(" — ")}
          </div>
        )}
      </div>
      <div className="text-[9px] shrink-0 tabular-nums pointer-events-none" style={{ color: "var(--music-text-muted)" }}>
        {track.duration ? formatDuration(track.duration) : ""}
      </div>
      {failed && !downloading && (
        <span
          className="text-[8px] font-semibold shrink-0 pointer-events-none"
          style={{ color: "var(--music-accent)" }}
        >
          Failed
        </span>
      )}
      {noStorage && (
        <button
          type="button"
          disabled={!saveToInternal}
          onClick={(e) => {
            e.stopPropagation();
            void openAuthorizeCleanupModal();
          }}
          aria-label={NOT_ENOUGH_STORAGE_LABEL}
          className="rf-music-tooltip-anchor shrink-0 flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[8px] font-semibold outline-none transition-colors focus:outline-none bg-[rgb(255_0_51/0.12)] text-[#ff6b85] enabled:hover:bg-[rgb(255_0_51/0.22)] enabled:hover:text-white disabled:cursor-default"
          data-tooltip={
            saveToInternal
              ? `${NOT_ENOUGH_STORAGE_LABEL}. Click to free up space; it starts on its own once there is space.`
              : `${NOT_ENOUGH_STORAGE_LABEL}. The download folder's disk is too full; it starts on its own once there is space.`
          }
        >
          <HardDrive size={9} strokeWidth={2.5} aria-hidden />
          No space
        </button>
      )}
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onDownload(); }}
        disabled={downloading}
        className={cn(
          "rf-music-tooltip-anchor shrink-0 w-5 h-5 rounded flex items-center justify-center transition-opacity disabled:opacity-40 outline-none focus:outline-none",
          downloading ? "opacity-100" : "opacity-0 group-hover:opacity-60 hover:!opacity-100",
        )}
        style={{ color: "var(--music-text-primary)" }}
        data-tooltip={downloading ? "Downloading" : "Download"}
      >
        {downloading ? (
          <Loader2 size={11} className="animate-spin" style={{ color: "var(--music-accent)" }} />
        ) : (
          <Download size={11} />
        )}
      </button>
    </motion.div>
  );
}
