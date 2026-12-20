import type { PointerEvent } from "react";
import { MusicMissingCover } from "../MusicMissingCover";
import { localThumbSrc } from "@/lib/localImageSrc";
import { MusicPlaylistCover } from "../MusicPlaylistCover";
import type { LibraryView, SidebarArtist, SidebarPlaylist } from "../musicLibrarySidebar";
import { cn } from "@/lib/utils";
import type { MusicCollection } from "../add-songs/musicCollectionDrag";
import { useMusicDropTarget } from "../add-songs/useMusicDropTarget";
import { LikedSongsCover } from "../LikedSongsCover";
import type { MediaFile } from "@/types";
import type { MusicPlaylistNavMenuState } from "../MusicPlaylistNavMenu";
import { LibraryRow } from "./LibraryRow";
import type { MusicDragMods, MusicDropZone, MusicSpring } from "../add-songs/musicPointerDrag";
import type { MusicPathsDrop } from "../add-songs/useMusicDropTarget";

/** Covers fill whatever box the view gives them; the view rounds and clips. */
const COVER_FILL = "block w-full h-full";

type RowDrops = {
  view: LibraryView;
  onDropPaths: (drop: MusicPathsDrop, mods: MusicDragMods) => void;
  onDropCollection: (collection: MusicCollection) => void;
  label: MusicDropZone["label"];
  spring: MusicSpring;
};

/** A playlist row: takes dragged tracks, and is itself dragged to reorder or merge. */
export function PlaylistItem({
  view,
  collapsed,
  playlist,
  active,
  playing,
  onOpen,
  onDropPaths,
  onDropCollection,
  label,
  spring,
  menuOpen,
  onMenu,
  dragging,
  mergeTarget,
  onPointerDown,
}: RowDrops & {
  collapsed: boolean;
  playlist: SidebarPlaylist;
  active: boolean;
  playing: boolean;
  onOpen: () => void;
  menuOpen: boolean;
  onMenu: (menu: MusicPlaylistNavMenuState) => void;
  dragging: boolean;
  /** A dragged playlist is held over this row's middle and would merge into it. */
  mergeTarget: boolean;
  onPointerDown: (e: PointerEvent) => void;
}) {
  const { record, title, tracks, coverFile } = playlist;
  const drop = useMusicDropTarget({
    onPaths: onDropPaths,
    onCollection: onDropCollection,
    accept: (c) => c.recordId !== record.id,
    label,
    spring,
  });

  return (
    <LibraryRow
      view={view}
      collapsed={collapsed}
      title={title}
      kind="Playlist"
      count={tracks.length}
      active={active}
      playing={playing}
      dropping={drop.over || mergeTarget}
      dragging={dragging}
      menuOpen={menuOpen}
      cover={
        <MusicPlaylistCover
          files={tracks}
          coverFile={coverFile}
          className={COVER_FILL}
          iconSize={view === "compact" ? 14 : 20}
          radius="0px"
          thumb
        />
      }
      onClick={onOpen}
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu({ record, tracks, coverFile, x: e.clientX, y: e.clientY });
      }}
      onPointerDown={onPointerDown}
      dropAttrs={drop.attrs}
    />
  );
}

/** Liked Songs, pinned on top: songs dropped here are liked; albums and artists ask first. */
export function LikedItem({
  view,
  collapsed,
  tracks,
  active,
  playing,
  onOpen,
  onDropPaths,
  onDropCollection,
  label,
  spring,
}: RowDrops & {
  collapsed: boolean;
  tracks: MediaFile[];
  active: boolean;
  playing: boolean;
  onOpen: () => void;
}) {
  const drop = useMusicDropTarget({
    onPaths: onDropPaths,
    onCollection: onDropCollection,
    label,
    spring,
  });
  return (
    <LibraryRow
      view={view}
      collapsed={collapsed}
      title="Liked Songs"
      kind="Playlist"
      count={tracks.length}
      pinned
      active={active}
      playing={playing}
      dropping={drop.over}
      cover={<LikedSongsCover className={COVER_FILL} radius="0px" />}
      onClick={onOpen}
      onContextMenu={(e) => e.preventDefault()}
      dropAttrs={drop.attrs}
    />
  );
}

export function ArtistItem({
  view,
  artist,
  active,
  onClick,
}: {
  view: LibraryView;
  artist: SidebarArtist;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <LibraryRow
      view={view}
      title={artist.name}
      kind="Artist"
      count={artist.trackCount}
      round
      active={active}
      onClick={onClick}
      cover={
        artist.cover ? (
          <img
            src={localThumbSrc(artist.cover)}
            alt=""
            loading="lazy"
            draggable={false}
            className={cn(COVER_FILL, "object-cover")}
          />
        ) : (
          <MusicMissingCover round className={COVER_FILL} />
        )
      }
    />
  );
}
