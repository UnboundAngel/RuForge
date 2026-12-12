import { Art, NowPlayingMark } from "../Cards";
import { MarqueeText } from "../MarqueeText";
import type { CompanionItem } from "../../types";

/** Spotify-style two-column shortcut tiles: art flush left, title beside it, one tap to play. */
export function QuickGrid({
  items,
  activeId,
  onPlay,
}: {
  items: CompanionItem[];
  activeId: string | null;
  onPlay: (item: CompanionItem) => void;
}) {
  return (
    <div className="ph-qgrid ph-pad-x">
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button key={item.id} type="button" className={`ph-qtile${active ? " ph-qtile--on" : ""}`} onClick={() => onPlay(item)}>
            <Art item={item} className="ph-qtile-art" />
            <MarqueeText text={item.title} className="ph-qtile-title" hover={!active} />
            {active ? <NowPlayingMark /> : null}
          </button>
        );
      })}
    </div>
  );
}
