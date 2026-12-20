import { TrackRow } from "./TrackRow";
import { X } from "./icons";
import { Sheet } from "./sheet/Sheet";
import type { CompanionItem } from "../types";
import "./queuesheet.css";

// Opens a little past half like Claude's medium sheets; dragging up reaches full height.
const QUEUE_DETENTS = [0.56, 1] as const;

type Props = {
  open: boolean;
  playlist: CompanionItem[];
  activeId: string | null;
  onPlay: (item: CompanionItem) => void;
  onClose: () => void;
};

export function QueueSheet({ open, playlist, activeId, onPlay, onClose }: Props) {
  const idx = playlist.findIndex((i) => i.id === activeId);
  const upNext = idx >= 0 ? playlist.slice(idx + 1) : playlist;
  const current = idx >= 0 ? playlist[idx] : undefined;

  return (
    <Sheet open={open} onClose={onClose} label="Up next" detents={QUEUE_DETENTS} kind="medium" className="ph-queue">
      <div className="ph-queue-head">
        <h2 className="ph-queue-title">Up next</h2>
        <button type="button" className="ph-icon-btn ph-icon-btn--tonal" onClick={onClose} aria-label="Close">
          <X size={18} strokeWidth={2.25} />
        </button>
      </div>
      <div className="ph-queue-scroll ph-sheet-scroll">
        {current ? (
          <>
            <h3 className="ph-section-label">Now playing</h3>
            <TrackRow item={current} active playable onPlay={() => onPlay(current)} />
          </>
        ) : null}
        <h3 className="ph-section-label">Next</h3>
        {upNext.length > 0 ? (
          <div className="ph-list">
            {upNext.map((item) => (
              <TrackRow key={item.id} item={item} active={false} playable onPlay={() => onPlay(item)} />
            ))}
          </div>
        ) : (
          <p className="ph-empty">Nothing after this one.</p>
        )}
      </div>
    </Sheet>
  );
}
