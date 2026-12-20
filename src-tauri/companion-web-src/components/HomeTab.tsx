import { memo, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { animate } from "motion/react";
import { CONTENT_ENTER, useReduced } from "../motion";
import { REDUCED_FADE } from "../motion/reduced";
import { buildHomeData, pickQuick, type HomeData } from "./home/homeData";
import { AlbumGrid, ArtistList, VideoFeed } from "./search/ResultLists";
import { MusicHome, VideoHome } from "./home/MusicHome";
import "./home/home.css";
import { TopBar, TopBarButton, type TopTab } from "./TopBar";
import { Search } from "./icons";
import type { Group } from "../library";
import type { CompanionItem, HomeChip } from "../types";

type HomeSub = "albums" | "artists" | "watched";

/** Sub-filters only appear when the library has something behind them. */
function homeTabs(data: HomeData): TopTab<HomeChip, HomeSub>[] {
  const music = [
    data.albums.length > 0 ? { id: "albums" as const, label: "Albums" } : null,
    data.artists.length > 0 ? { id: "artists" as const, label: "Artists" } : null,
  ].filter((s) => s !== null);
  return [
    { id: "all", label: "For you" },
    { id: "music", label: "Music", subs: music },
    { id: "videos", label: "Videos", subs: data.watched.length > 0 ? [{ id: "watched", label: "Watched" }] : [] },
  ];
}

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
  onMenu: () => void;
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

const CHIP_ORDER: HomeChip[] = ["all", "music", "videos"];
const SUB_ORDER: HomeSub[] = ["albums", "artists", "watched"];
const SLIDE_PX = 28;

const paneKey = (chip: HomeChip, sub: HomeSub | null) => `${chip}:${sub ?? ""}`;
const panePos = (key: string) => {
  const [chip, sub] = key.split(":");
  return CHIP_ORDER.indexOf(chip as HomeChip) * 10 + (sub ? SUB_ORDER.indexOf(sub as HomeSub) + 1 : 0);
};

/**
 * A filter's content stays mounted once seen and only hides, so switching back keeps its rows, covers and
 * swipe state instead of rebuilding the page. The pane coming in slides from the side of the picked filter.
 */
function Pane({ active, dir, still, reduce, first, children }: { active: boolean; dir: number; still: boolean; reduce: boolean; first: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // The pane Home opens on is already there; every later one arrives with the slide.
  const shown = useRef(first && active);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !active || shown.current === active || still) {
      shown.current = active;
      return;
    }
    shown.current = active;
    const from = reduce ? 0 : dir * SLIDE_PX;
    // The old pane is gone the instant this one shows, so it never starts from nothing: a dip to 0 reads as a black flash.
    void animate(el, { opacity: [reduce ? 0.6 : 0.7, 1], x: [from, 0] }, reduce ? REDUCED_FADE : CONTENT_ENTER);
  }, [active, dir, still, reduce]);
  return (
    <div ref={ref} className="ph-home-body" data-parked={active ? undefined : ""} inert={!active} aria-hidden={!active}>
      {children}
    </div>
  );
}

function SubBody({ sub, data, playsHere, rest }: { sub: HomeSub; data: HomeData; playsHere: Props["playsHere"]; rest: Pick<Props, "activeId" | "onPlay" | "onOpen"> }) {
  if (sub === "albums") return <AlbumGrid groups={data.albums} onOpen={rest.onOpen} />;
  if (sub === "artists") return <ArtistList groups={data.artists} q="" onOpen={rest.onOpen} />;
  return <VideoFeed items={data.watched} activeId={rest.activeId} playsHere={playsHere} onPlay={(item) => rest.onPlay(item, data.watched, "Watched")} />;
}

export const HomeTab = memo(function HomeTab({ items, recentIds, chip, refreshing, playsHere, onChip, onSearch, onMenu, ...rest }: Props) {
  const data = useMemo(() => buildHomeData(items, recentIds, playsHere), [items, recentIds, playsHere]);
  const tabs = useMemo(() => homeTabs(data), [data]);
  const [picked, setPicked] = useState<HomeSub | null>(null);
  const sub = picked && tabs.find((t) => t.id === chip)?.subs?.some((s) => s.id === picked) ? picked : null;
  const quick = useMemo(() => ({ all: pickQuick(data, "all"), music: pickQuick(data, "music") }), [data]);
  const pickChip = (c: HomeChip) => {
    setPicked(null);
    onChip(c);
  };
  const reduce = useReduced();
  const key = paneKey(chip, sub);
  const [seen, setSeen] = useState<string[]>([key]);
  if (!seen.includes(key)) setSeen([...seen, key]);
  const last = useRef(key);
  const dir = Math.sign(panePos(key) - panePos(last.current));
  // For you and Music share most of their content, so sliding between them only reads as the screen jittering.
  const topLevel = (k: string) => k.endsWith(":") && !k.startsWith("videos");
  const still = topLevel(key) && topLevel(last.current);
  useLayoutEffect(() => {
    last.current = key;
  }, [key]);
  const body = (k: string) => {
    const [c, s] = k.split(":") as [HomeChip, HomeSub | ""];
    if (s) return <SubBody sub={s} data={data} playsHere={playsHere} rest={rest} />;
    if (c === "videos") return <VideoHome data={data} {...rest} />;
    return <MusicHome data={data} quickPicks={c === "all" ? quick.all : quick.music} showVideos={c === "all"} {...rest} />;
  };

  return (
    <div className="ph-home">
      <TopBar
        onAvatar={onMenu}
        trailing={
          <TopBarButton label="Search" onClick={onSearch}>
            <Search size={20} strokeWidth={2.25} />
          </TopBarButton>
        }
        tabs={{ value: chip, sub, options: tabs, onChange: pickChip, onSub: setPicked }}
      />

      {items.length === 0 ? <EmptyHome refreshing={refreshing} /> : null}
      {seen.map((k) => (
        <Pane key={k} active={k === key} dir={dir} still={still} reduce={reduce} first={k === seen[0]}>
          {body(k)}
        </Pane>
      ))}
    </div>
  );
});
