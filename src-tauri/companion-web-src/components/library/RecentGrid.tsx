import type { Group } from "../../library";
import type { CompanionItem } from "../../types";
import { GroupEntry, ItemEntry } from "./LibraryEntry";
import type { RecentEntry } from "./libraryView";

type Props = {
  entries: RecentEntry[];
  activeId: string | null;
  onOpen: (group: Group) => void;
  onPlay: (item: CompanionItem) => void;
};

export function RecentGrid({ entries, activeId, onOpen, onPlay }: Props) {
  return (
    <section className="ph-lib-recent" aria-labelledby="ph-lib-recent-title">
      <h2 id="ph-lib-recent-title" className="ph-lib-recent-title ph-pad-x">Recently added</h2>
      <div className="ph-lib-grid ph-pad-x">
        {entries.map((e) =>
          e.group ? (
            <GroupEntry key={e.key} group={e.group} onOpen={() => onOpen(e.group)} />
          ) : (
            <ItemEntry key={e.key} item={e.item} active={e.item.id === activeId} playable onPlay={() => onPlay(e.item)} />
          ),
        )}
      </div>
    </section>
  );
}
