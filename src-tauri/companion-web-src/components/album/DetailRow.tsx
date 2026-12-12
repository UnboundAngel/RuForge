import { Art } from "../Cards";
import { SaveButton } from "../SaveButton";
import { CircleArrowDown } from "../icons";
import { useOfflineState } from "../../offlineStore";
import { fmtDuration, itemMediaType, type CompanionItem } from "../../types";
import type { TrackLabel } from "./trackLabel";

type Props = {
  item: CompanionItem;
  label: TrackLabel;
  active: boolean;
  playable: boolean;
  onPlay: () => void;
};

/** Only a saved or moving download earns a mark; unsaved rows stay clean. Saving and failed keep the tap to cancel or retry. */
function SaveMark({ item, saved }: { item: CompanionItem; saved: boolean }) {
  const { progress, queued, failed } = useOfflineState();
  if (progress.has(item.id) || queued.has(item.id) || failed.has(item.id)) {
    return <SaveButton item={item} size={18} className="ph-drow-save" />;
  }
  return saved ? <CircleArrowDown size={15} strokeWidth={2.25} className="ph-drow-saved" aria-label="On this phone" /> : null;
}

/**
 * Album, artist and collection track row. Each song carries its own cover because YouTube
 * downloads rarely share art, so the cover replaces the track number instead of joining it.
 */
export function DetailRow({ item, label, active, playable, onPlay }: Props) {
  const saved = useOfflineState().saved.has(item.id);
  const video = itemMediaType(item) === "video";
  const dur = item.durationSecs ? fmtDuration(item.durationSecs) : null;
  const credit = playable ? label.credit : "Can't play on this device";

  return (
    <button
      type="button"
      className={`ph-drow${active ? " ph-drow--active" : ""}${playable ? "" : " ph-drow--off"}${saved ? " ph-drow--saved" : ""}`}
      onClick={() => { if (playable) onPlay(); }}
      aria-disabled={!playable}
      aria-current={active || undefined}
    >
      <Art item={item} className={`ph-drow-art${video ? " ph-drow-art--wide" : ""}`} iconSize={18} />
      <span className="ph-drow-text">
        <span className="ph-drow-title">{label.title}</span>
        {credit ? <span className="ph-drow-credit">{credit}</span> : null}
      </span>
      <SaveMark item={item} saved={saved} />
      {dur ? <span className="ph-drow-dur">{dur}</span> : null}
    </button>
  );
}
