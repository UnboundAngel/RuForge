import { useMemo, useState, type CSSProperties } from "react";
import { ReleaseCard, VideoCard } from "./Cards";
import { NavBar } from "./NavBar";
import { AlbumFooter } from "./album/AlbumFooter";
import { DetailActions } from "./album/DetailActions";
import { DetailHeader } from "./album/DetailHeader";
import { DetailTracks } from "./album/DetailTracks";
import { useArtTint } from "../artColor";
import { useLargeTitle } from "./useLargeTitle";
import { albumGroups, albumsByYear, artistKeyOf, isAudio, isVideo, sortArtistSongs, type Group } from "../library";
import type { ArtistSort, CompanionItem } from "../types";
import "./album/album.css";

type Props = {
  group: Group;
  allItems: CompanionItem[];
  activeId: string | null;
  paused: boolean;
  playsHere: (item: CompanionItem) => boolean;
  onBack: () => void;
  onOpen: (group: Group) => void;
  onOpenArtist: (item: CompanionItem) => void;
  onPlay: (item: CompanionItem, list: CompanionItem[], context: string) => void;
  onShuffle: (list: CompanionItem[], context: string) => void;
  onTogglePlay: () => void;
};

/** The artist an album or artist page belongs to; collections have none. */
function ownerKey(group: Group): string | null {
  if (group.kind === "artist") return group.key.slice("artist:".length);
  if (group.kind === "album" && group.items[0]) return artistKeyOf(group.items[0]);
  return null;
}

/** Every album in the library by the page's artist, oldest first. */
function useOwnerAlbums(group: Group, allItems: CompanionItem[], playsHere: Props["playsHere"]): Group[] {
  const key = ownerKey(group);
  return useMemo(() => {
    if (!key) return [];
    const audio = allItems.filter((i) => isAudio(i) && playsHere(i) && artistKeyOf(i) === key);
    return albumsByYear(albumGroups(audio));
  }, [allItems, key, playsHere]);
}

export function DetailPage(props: Props) {
  const { group, activeId, paused, playsHere, onBack, onOpen, onOpenArtist, onPlay, onShuffle, onTogglePlay } = props;
  const { titleRef, under } = useLargeTitle<HTMLHeadingElement>();
  const tint = useArtTint(group.cover);
  const [sort, setSort] = useState<ArtistSort>("album");
  const albums = useOwnerAlbums(group, props.allItems, playsHere);

  const rows = useMemo(
    () => (group.kind === "artist" ? sortArtistSongs(group.items, albums, sort) : group.items),
    [group, albums, sort],
  );
  const playable = rows.filter(playsHere);
  const loaded = activeId !== null && group.items.some((i) => i.id === activeId);
  const videosOnly = group.items.length > 0 && group.items.every(isVideo);
  const title = group.title;
  const style = tint ? ({ "--page-tint": tint.deep } as CSSProperties) : undefined;
  const play = (item: CompanionItem) => onPlay(item, playable, title);

  return (
    <div className={`ph-detail ph-detail--${group.kind}`} style={style}>
      <NavBar title={title} solid={under} onBack={onBack} overArt />
      <DetailHeader group={group} albums={albums} titleRef={titleRef} onOpenArtist={() => group.items[0] && onOpenArtist(group.items[0])} />

      <div className="ph-detail-body">
        {videosOnly ? null : (
          <DetailActions
            title={title}
            playable={playable}
            loaded={loaded}
            playing={loaded && !paused}
            onPlay={onPlay}
            onShuffle={onShuffle}
            onTogglePlay={onTogglePlay}
          />
        )}

        {group.kind === "artist" && albums.length > 0 ? (
          <section className="ph-detail-section">
            <h2 className="ph-section-label">Albums</h2>
            <div className="ph-release-grid">
              {albums.map((a) => <ReleaseCard key={a.key} group={a} onOpen={() => onOpen(a)} />)}
            </div>
          </section>
        ) : null}

        {videosOnly ? (
          <div className="ph-vfeed">
            {group.items.map((item) => (
              <VideoCard key={item.id} item={item} active={item.id === activeId} playable={playsHere(item)} onPlay={() => play(item)} />
            ))}
          </div>
        ) : (
          <DetailTracks group={group} rows={rows} sort={sort} activeId={activeId} playsHere={playsHere} onSort={setSort} onPlay={play} />
        )}
      </div>

      {group.kind === "album" ? <AlbumFooter group={group} more={albums.filter((a) => a.key !== group.key)} onOpen={onOpen} /> : null}
    </div>
  );
}
