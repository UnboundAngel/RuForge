import type { Group } from "../../library";
import type { CompanionItem, LibrarySection } from "../../types";
import { GroupEntry, ItemEntry } from "./LibraryEntry";

// Video frames go one full-width 16:9 column: two clips side by side are too small to read on a phone.
const LAYOUT: Record<LibrarySection, "list" | "grid" | "feed"> = {
  songs: "list",
  saved: "list",
  albums: "grid",
  artists: "grid",
  videos: "feed",
};

// Only the first screens' worth glide on a sort change; measuring hundreds of rows would stall the tap.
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

export function ItemList({ section, items, order, activeId, playsHere, onPlayItem }: ItemsProps) {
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

export function GroupGrid({ groups, order, onOpen }: { groups: Group[]; order: string; onOpen: (group: Group) => void }) {
  return (
    <div className="ph-lib-grid ph-pad-x">
      {groups.map((g, i) => <GroupEntry key={g.key} group={g} reorder={glide(i, order)} onOpen={() => onOpen(g)} />)}
    </div>
  );
}
