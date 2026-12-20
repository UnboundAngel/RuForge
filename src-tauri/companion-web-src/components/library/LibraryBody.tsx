import { useCallback, useState } from "react";
import type { Group } from "../../library";
import type { CompanionItem, LibrarySection } from "../../types";
import { SwipeRow } from "../SwipeRow";
import { GroupEntry, ItemEntry } from "./LibraryEntry";
import { useVirtualRows } from "./useVirtualRows";

// Video frames go one full-width 16:9 column: two clips side by side are too small to read on a phone.
const LAYOUT: Record<LibrarySection, "list" | "grid" | "feed"> = {
  songs: "list",
  saved: "list",
  albums: "grid",
  artists: "grid",
  videos: "feed",
};

// Only the first screens' worth glide on a sort change; measuring hundreds of rows would stall the tap.
// The virtualized song list needs no cap: it never builds more than about three screens.
const GLIDE_CAP = 48;

const glide = (i: number, order: string): string | undefined => (i < GLIDE_CAP ? order : undefined);

type ItemsProps = {
  section: LibrarySection;
  items: CompanionItem[];
  /** Changes with the sort, which is what moves the rows. */
  order: string;
  activeId: string | null;
  playsHere: (item: CompanionItem) => boolean;
  onPlayItem: (item: CompanionItem) => void;
};

// Song lists take Spotify's row swipes; the video feed's full-width frames scroll past instead.
export function ItemList(props: ItemsProps) {
  return LAYOUT[props.section] === "list" ? <SongList {...props} /> : <FeedList {...props} />;
}

function FeedList({ section, items, order, activeId, playsHere, onPlayItem }: ItemsProps) {
  return (
    <div className={`ph-lib-${LAYOUT[section]} ph-pad-x`}>
      {items.map((item, i) => (
        <ItemEntry
          key={item.id}
          item={item}
          active={item.id === activeId}
          playable={playsHere(item)}
          reorder={glide(i, order)}
          onPlay={() => onPlayItem(item)}
        />
      ))}
    </div>
  );
}

/** Hundreds of songs: only the rows near the screen are built, spacers hold the rest of the height. */
function SongList({ items, order, activeId, playsHere, onPlayItem }: ItemsProps) {
  const [swiping, setSwiping] = useState<string | null>(null);
  const onSwipe = useCallback((id: string, moving: boolean) => {
    setSwiping((cur) => (moving ? id : cur === id ? null : cur));
  }, []);
  const at = swiping === null ? -1 : items.findIndex((item) => item.id === swiping);
  const { listRef, slots } = useVirtualRows(items.length, at < 0 ? null : at, ":scope > .ph-swipe");

  return (
    <div ref={listRef} className="ph-lib-list ph-pad-x">
      {slots.map((slot) => {
        if (slot.kind === "gap") return <div key={slot.key} className="ph-lib-spacer" style={{ height: slot.height }} aria-hidden />;
        const item = items[slot.index];
        if (!item) return null;
        // Only built rows exist to glide, so every one of them takes the sort glide. A swiping row
        // clips to its own box, so the glide sits on the wrapper.
        return (
          <SwipeRow key={item.id} item={item} enabled={playsHere(item)} reorder={order} onMoving={onSwipe}>
            <ItemEntry item={item} active={item.id === activeId} playable={playsHere(item)} onPlay={() => onPlayItem(item)} />
          </SwipeRow>
        );
      })}
    </div>
  );
}

export function GroupGrid({ groups, order, onOpen }: { groups: Group[]; order: string; onOpen: (group: Group) => void }) {
  return (
    <div className="ph-lib-grid ph-pad-x">
      {groups.map((g, i) => <GroupEntry key={g.key} group={g} reorder={glide(i, order)} onOpen={() => onOpen(g)} />)}
    </div>
  );
}
