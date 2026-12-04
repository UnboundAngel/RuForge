import type { PointerEvent } from "react";
import { MusicMissingCover } from "../MusicMissingCover";
import { localThumbSrc } from "@/lib/localImageSrc";
import { MusicPlaylistCover } from "../MusicPlaylistCover";
import type { SidebarArtist, SidebarPlaylist } from "../musicLibrarySidebar";
import type { MusicCollection } from "../add-songs/musicCollectionDrag";
import { useMusicDropTarget } from "../add-songs/useMusicDropTarget";
import { LikedSongsCover } from "../LikedSongsCover";
import type { MediaFile } from "@/types";
import type { MusicPlaylistNavMenuState } from "../MusicPlaylistNavMenu";
import { LibraryRow } from "./LibraryRow";
import { songs } from "./songCount";
import type { MusicDragMods, MusicDropZone, MusicSpring } from "../add-songs/musicPointerDrag";
import type { MusicPathsDrop } from "../add-songs/useMusicDropTarget";

type RowDrops = {
  onDropPaths: (drop: MusicPathsDrop, mods: MusicDragMods) => void;
  onDropCollection: (collection: MusicCollection) => void;
  label: MusicDropZone["label"];
  spring: MusicSpring;
};

/** A playlist row: takes dragged tracks, and is itself dragged to reorder or merge. */
export function PlaylistItem({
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
      collapsed={collapsed}
      title={title}
      subtitle={`Playlist · ${songs(tracks.length)}`}
      active={active}
      playing={playing}
      dropping={drop.over || mergeTarget}
      dragging={dragging}
      menuOpen={menuOpen}
      cover={<MusicPlaylistCover files={tracks} coverFile={coverFile} className="w-12 h-12" iconSize={20} radius="6px" thumb />}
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
      collapsed={collapsed}
      title="Liked Songs"
      subtitle={`Playlist · ${songs(tracks.length)}`}
      pinned
      active={active}
      playing={playing}
      dropping={drop.over}
      cover={<LikedSongsCover className="w-12 h-12" radius="6px" />}
      onClick={onOpen}
      onContextMenu={(e) => e.preventDefault()}
      dropAttrs={drop.attrs}
    />
  );
}

export function ArtistItem({ artist, active, onClick }: { artist: SidebarArtist; active: boolean; onClick: () => void }) {
  return (
    <LibraryRow
      title={artist.name}
      subtitle={`Artist · ${songs(artist.trackCount)}`}
      active={active}
      onClick={onClick}
      cover={
        artist.cover ? (
          <img
            src={localThumbSrc(artist.cover)}
            alt=""
            loading="lazy"
            draggable={false}
            className="block w-12 h-12 rounded-full object-cover"
          />
        ) : (
          <MusicMissingCover round className="w-12 h-12" />
        )
      }
    />
  );
}
