import type { CompanionItem } from "../../types";
import { ItemList } from "../library/LibraryBody";
import { Sheet } from "../sheet/Sheet";

const CONTEXT = "Recently played";

export type RecentsPlayer = {
  activeId: string | null;
  playsHere: (item: CompanionItem) => boolean;
  onPlay: (item: CompanionItem, list: CompanionItem[], context: string) => void;
};

type Props = { open: boolean; onClose: () => void; recent: CompanionItem[]; player: RecentsPlayer };

export function RecentsDrawer({ open, onClose, recent, player }: Props) {
  const { activeId, playsHere, onPlay } = player;
  const playable = recent.filter(playsHere);
  return (
    <Sheet open={open} onClose={onClose} label={CONTEXT} className="ph-side-recents-sheet">
      <h2 className="ph-side-recents-title">{CONTEXT}</h2>
      <div className="ph-side-recents-scroll ph-sheet-scroll">
        {recent.length === 0 ? (
          <p className="ph-panel-note ph-side-recents-note">dang.. nothing played yet. Pick something on Home and it lands here.</p>
        ) : (
          <ItemList section="songs" items={recent} order="recent" activeId={activeId} playsHere={playsHere} onPlayItem={(item) => onPlay(item, playable, CONTEXT)} />
        )}
      </div>
    </Sheet>
  );
}
