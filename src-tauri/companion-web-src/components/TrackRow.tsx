import { Art, NowPlayingMark } from "./Cards";
import { useOfflineState } from "../offlineStore";
import { RowTitle } from "./Highlight";
import { SaveButton } from "./SaveButton";
import { fmtDuration, itemMediaType, type CompanionItem } from "../types";

type Props = {
  item: CompanionItem;
  active: boolean;
  playable: boolean;
  kindLabel?: boolean;
  /** Lowercase search text to brighten inside the title. */
  mark?: string;
  onPlay: () => void;
};

function subtitle(item: CompanionItem, video: boolean, { playable, kindLabel }: Props): string | null {
  if (!playable) return "Can't play on this device";
  const kind = kindLabel ? (video ? "Video" : "Song") : null;
  return [kind, item.artist].filter(Boolean).join(" · ");
}

export function TrackRow(props: Props) {
  const { item, active, playable, mark, onPlay } = props;
  const saved = useOfflineState().saved.has(item.id);
  const video = itemMediaType(item) === "video";
  const dur = item.durationSecs ? fmtDuration(item.durationSecs) : null;
  const sub = subtitle(item, video, props);

  return (
    <button
      type="button"
      className={`ph-row${active ? " ph-row--active" : ""}${playable ? "" : " ph-row--off"}${saved ? " ph-row--saved" : ""}`}
      onClick={() => { if (playable) onPlay(); }}
      aria-disabled={!playable}
    >
      <Art item={item} className={`ph-row-art${video ? " ph-row-art--wide" : ""}`} iconSize={16} />
      <span className="ph-row-text">
        <RowTitle text={item.title} mark={mark} />
        {sub ? <span className="ph-row-meta">{sub}</span> : null}
      </span>
      {active ? <NowPlayingMark /> : null}
      {playable ? <SaveButton item={item} size={20} /> : null}
      {dur ? <span className="ph-row-dur">{dur}</span> : null}
    </button>
  );
}
