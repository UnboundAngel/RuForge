import { memo, useMemo } from "react";
import { m } from "motion/react";
import { enterUp, pageTransition } from "../motion";
import { buildHomeData, pickQuick } from "./home/homeData";
import { MusicHome, VideoHome } from "./home/MusicHome";
import "./home/home.css";
import { TopBar, TopBarButton, type TopTab } from "./TopBar";
import { Search } from "./icons";
import type { Group } from "../library";
import type { CompanionItem, HomeChip } from "../types";

const HOME_TABS: TopTab<HomeChip>[] = [
  { id: "all", label: "For you" },
  { id: "music", label: "Music" },
  { id: "videos", label: "Videos" },
];

type Props = {
  items: CompanionItem[];
  recentIds: string[];
  chip: HomeChip;
  activeId: string | null;
  paused: boolean;
  refreshing: boolean;
  playsHere: (item: CompanionItem) => boolean;
  onChip: (c: HomeChip) => void;
  onSearch: () => void;
  onPlay: (item: CompanionItem, list: CompanionItem[], context: string) => void;
  onToggle: () => void;
  onOpen: (group: Group) => void;
};

function EmptyHome({ refreshing }: { refreshing: boolean }) {
  return (
    <div className="ph-pad-x">
      <h1 className="ph-title">{refreshing ? "Loading your library" : "Nothing here yet"}</h1>
      <p className="ph-sub">
        {refreshing ? "RuForge is reading your library on your PC." : "Songs and videos you download with RuForge on your PC show up here."}
      </p>
    </div>
  );
}

export const HomeTab = memo(function HomeTab({ items, recentIds, chip, refreshing, playsHere, onChip, onSearch, ...rest }: Props) {
  const data = useMemo(() => buildHomeData(items, recentIds, playsHere), [items, recentIds, playsHere]);
  const quickPicks = useMemo(() => pickQuick(data, chip), [chip, data]);

  return (
    <div className="ph-home">
      <TopBar
        title="RuForge"
        trailing={
          <TopBarButton label="Search" onClick={onSearch}>
            <Search size={20} strokeWidth={2.25} />
          </TopBarButton>
        }
        tabs={{ value: chip, options: HOME_TABS, onChange: onChip }}
      />

      <m.div key={chip} {...enterUp} transition={pageTransition} className="ph-home-body">
        {items.length === 0 ? <EmptyHome refreshing={refreshing} /> : null}
        {chip === "videos" ? (
          <VideoHome data={data} {...rest} />
        ) : (
          <MusicHome data={data} quickPicks={quickPicks} showVideos={chip === "all"} onChip={onChip} {...rest} />
        )}
      </m.div>
    </div>
  );
});
