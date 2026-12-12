import { memo, useMemo } from "react";
import { HardDrive, Search } from "../icons";
import { HeaderButton, PageHeader } from "../PageHeader";
import { openIntro } from "../../intro";
import { useOfflineState } from "../../offlineStore";
import type { StackPage } from "../../library";
import type { CompanionItem } from "../../types";
import { CategoryDock } from "./CategoryDock";
import { CategoryList } from "./CategoryList";
import { useCategoryCollapse } from "./useCategoryCollapse";
import { RecentGrid } from "./RecentGrid";
import { rootData } from "./libraryView";
import "./library.css";

type Props = {
  items: CompanionItem[];
  activeId: string | null;
  playsHere: (item: CompanionItem) => boolean;
  onSearch: () => void;
  onPlay: (item: CompanionItem, list: CompanionItem[], context: string) => void;
  onOpen: (page: StackPage) => void;
};

/** Apple Music's Library root: a few big category rows that push their own page and fold into a bar of icons on scroll, then the newest art. */
export const LibraryTab = memo(function LibraryTab({ items, activeId, playsHere, onSearch, onPlay, onOpen }: Props) {
  const { saved } = useOfflineState();
  const data = useMemo(() => rootData(items, saved, playsHere), [items, saved, playsHere]);
  const ref = useCategoryCollapse<HTMLDivElement>();

  return (
    <div className="ph-libtab" ref={ref}>
      <CategoryDock onOpen={onOpen} />
      <PageHeader
        title="Library"
        trailing={
          <>
            <HeaderButton label="Downloads and storage" onClick={() => openIntro("storage")}>
              <HardDrive size={22} strokeWidth={2} />
            </HeaderButton>
            <HeaderButton label="Search your library" onClick={onSearch}>
              <Search size={22} strokeWidth={2.25} />
            </HeaderButton>
          </>
        }
      />
      <CategoryList counts={data.counts} onOpen={onOpen} />
      {data.recent.length > 0 ? (
        <RecentGrid
          entries={data.recent}
          activeId={activeId}
          onOpen={onOpen}
          onPlay={(item) => onPlay(item, data.recentSongs, "Recently added")}
        />
      ) : null}
    </div>
  );
});
