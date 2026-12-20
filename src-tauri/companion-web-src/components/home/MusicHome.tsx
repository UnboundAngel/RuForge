import { CoverCard, VideoCard } from "../Cards";
import { Shelf } from "../SquishShelf";
import { ArtistCircle } from "./ArtistCircle";
import { HomeHero } from "./HomeHero";
import { QuickGrid } from "./QuickGrid";
import type { HomeData } from "./homeData";
import type { CompanionItem } from "../../types";
import { collection, type Group } from "../../library";

const SHELF_MAX = 12;

type Props = {
  data: HomeData;
  quickPicks: CompanionItem[];
  showVideos: boolean;
  activeId: string | null;
  paused: boolean;
  onPlay: (item: CompanionItem, list: CompanionItem[], context: string) => void;
  onToggle: () => void;
  onOpen: (group: Group) => void;
};

function SongShelf({ title, items, activeId, big, onPlay }: { title: string; items: CompanionItem[]; activeId: string | null; big?: boolean; onPlay: Props["onPlay"] }) {
  if (items.length === 0) return null;
  return (
    <Shelf title={title} className={big ? "ph-shelf--big" : undefined}>
      {items.slice(0, SHELF_MAX).map((item) => (
        <CoverCard key={item.id} cover={item} title={item.title} subtitle={item.artist} active={item.id === activeId} onClick={() => onPlay(item, items, title)} />
      ))}
    </Shelf>
  );
}

function Lead({ data, quickPicks, activeId, paused, onPlay, onToggle }: Pick<Props, "data" | "quickPicks" | "activeId" | "paused" | "onPlay" | "onToggle">) {
  const [hero, ...rotation] = quickPicks;
  if (!hero) return null;
  const loaded = hero.id === activeId;
  return (
    <>
      <HomeHero
        item={hero}
        label={data.history[0]?.id === hero.id ? "Last played" : "Newest download"}
        playing={loaded ? !paused : null}
        onPlay={() => (loaded ? onToggle() : onPlay(hero, quickPicks, "Quick picks"))}
      />
      {rotation.length > 0 ? (
        <QuickGrid items={rotation} activeId={activeId} onPlay={(item) => onPlay(item, quickPicks, "Quick picks")} />
      ) : null}
    </>
  );
}

/** Music and All chips: the hero leads, then shelves ordered by how likely each is to be wanted now. */
export function MusicHome(props: Props) {
  const { data, showVideos, activeId, onPlay, onOpen } = props;
  return (
    <>
      {data.artists.length > 0 ? (
        <Shelf className="ph-shelf--stories">
          {data.artists.slice(0, SHELF_MAX).map((g) => (
            <ArtistCircle key={g.key} group={g} onOpen={() => onOpen(g)} />
          ))}
        </Shelf>
      ) : null}
      <Lead {...props} />
      <SongShelf title="Recently added" items={data.audio} activeId={activeId} big onPlay={onPlay} />
      {data.albums.length > 0 ? (
        <Shelf title="Albums">
          {data.albums.slice(0, SHELF_MAX).map((g) => (
            <CoverCard key={g.key} cover={g.cover} title={g.title} subtitle={g.subtitle} onClick={() => onOpen(g)} />
          ))}
        </Shelf>
      ) : null}
      <SongShelf title="Long listens" items={data.mixes} activeId={activeId} onPlay={onPlay} />
      {showVideos && data.videos.length > 0 ? (
        <Shelf
          title="Videos"
          action={
            data.videos.length > SHELF_MAX ? (
              <button type="button" className="ph-see-all" data-swipe-open onClick={() => onOpen(collection("videos", "Videos", data.videos))}>
                See all
              </button>
            ) : undefined
          }
        >
          {data.videos.slice(0, SHELF_MAX).map((item) => (
            <VideoCard key={item.id} item={item} shelf active={item.id === activeId} playable onPlay={() => onPlay(item, data.videos, "Videos")} />
          ))}
        </Shelf>
      ) : null}
    </>
  );
}

/** Videos chip: what was being watched, then every download as a feed. */
export function VideoHome({ data, activeId, onPlay, onOpen }: Pick<Props, "data" | "activeId" | "onPlay" | "onOpen">) {
  return (
    <>
      {data.watched.length > 0 ? (
        <Shelf title="Keep watching">
          {data.watched.slice(0, SHELF_MAX).map((item) => (
            <VideoCard key={item.id} item={item} shelf active={item.id === activeId} playable onPlay={() => onPlay(item, data.watched, "Keep watching")} />
          ))}
        </Shelf>
      ) : null}
      <section className="ph-shelf">
        <div className="ph-shelf-head">
          <h2 className="ph-shelf-title">Latest downloads</h2>
          {data.videos.length > 0 ? (
            <button type="button" className="ph-see-all" data-swipe-open onClick={() => onOpen(collection("videos", "Videos", data.videos))}>
              {data.videos.length} videos
            </button>
          ) : null}
        </div>
        {data.videos.length === 0 ? (
          <p className="ph-empty ph-pad-x">Videos you download with RuForge show up here.</p>
        ) : (
          <div className="ph-vfeed ph-pad-x">
            {data.videos.map((item) => (
              <VideoCard key={item.id} item={item} active={item.id === activeId} playable onPlay={() => onPlay(item, data.videos, "Videos")} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
