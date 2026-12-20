import { useMemo, useState } from "react";
import { bestCoverPath } from "@/mediaKind";
import { AnimatePresence, motion } from "framer-motion";
import { overlayPanelTransition } from "@/lib/overlayMotion";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { cn } from "@/lib/utils";
import { useActiveQueueSource } from "../useActiveQueueSource";
import { resolveLikedFiles } from "../musicLikedTracks";
import {
  readLibrarySort,
  readLibraryView,
  sidebarArtists,
  placeId,
  sidebarPlaylists,
  writeLibrarySort,
  writeLibraryView,
  type LibraryFilter,
  type LibrarySort,
  type LibraryView,
} from "../musicLibrarySidebar";
import { MusicAddSongsDialog } from "../add-songs/MusicAddSongsDialog";
import { useLibraryRowDrops } from "./useLibraryRowDrops";
import { confirmAndMergeMusicPlaylists, saveLibraryOrder } from "../musicPlaylistArrange";
import { useMusicLibraryTracks, useMusicPlaylistRecords } from "../useMusicPlaylists";
import { MusicPlaylistNavMenu, type MusicPlaylistNavMenuState } from "../MusicPlaylistNavMenu";
import { LibraryHeader } from "./LibraryHeader";
import { ArtistItem, LikedItem, PlaylistItem } from "./LibraryItems";
import { songs } from "./songCount";
import { LibraryDragChip } from "./LibraryDragChip";
import { useNewPlaylistDrop } from "./LibraryNewPlaylistDrop";
import { useMusicExplorerDrops } from "../add-songs/useMusicExplorerDrops";
import { LIBRARY_DRAG_ATTR, useLibraryDrag } from "./useLibraryDrag";

/**
 * Spotify's "Your Library" list: filter chips, search and sort, then Liked Songs pinned
 * above playlists (drop targets for dragged tracks). Collapsed, it is a rail of covers.
 */
export function LibrarySidebar({ collapsed = false }: { collapsed?: boolean }) {
  const musicDetail = useRuforgeStore((s) => s.musicDetail);
  const musicLikedKeys = useRuforgeStore((s) => s.musicLikedKeys);
  const queueSource = useActiveQueueSource();
  const openMusicLiked = useRuforgeStore((s) => s.openMusicLiked);
  const openMusicPlaylist = useRuforgeStore((s) => s.openMusicPlaylist);
  const openMusicArtist = useRuforgeStore((s) => s.openMusicArtist);
  const libraryTracks = useMusicLibraryTracks();
  const records = useMusicPlaylistRecords();
  const likedTracks = useMemo(() => resolveLikedFiles(libraryTracks), [libraryTracks, musicLikedKeys]);

  const [filter, setFilter] = useState<LibraryFilter>(null);
  const [sort, setSortState] = useState<LibrarySort>(readLibrarySort);
  const [view, setViewState] = useState<LibraryView>(readLibraryView);
  const [query, setQuery] = useState("");
  const [navMenu, setNavMenu] = useState<MusicPlaylistNavMenuState | null>(null);

  const listQuery = collapsed ? "" : query;
  const showArtists = filter === "artists" && !collapsed;
  const playlists = useMemo(
    () => sidebarPlaylists(records, libraryTracks, sort, listQuery),
    [records, libraryTracks, sort, listQuery],
  );
  const artists = useMemo(
    () => (showArtists ? sidebarArtists(libraryTracks, sort, listQuery) : []),
    [showArtists, libraryTracks, sort, listQuery],
  );
  const showLiked =
    likedTracks.length > 0 &&
    !showArtists &&
    (!listQuery.trim() || "liked songs".includes(listQuery.trim().toLowerCase()));
  const playingPlaylist = queueSource?.kind === "playlist" ? queueSource.label : null;

  const setSort = (next: LibrarySort) => {
    setSortState(next);
    writeLibrarySort(next);
  };
  const setView = (next: LibraryView) => {
    setViewState(next);
    writeLibraryView(next);
  };

  const { adding, dropOn } = useLibraryRowDrops(libraryTracks);

  const newDrop = useNewPlaylistDrop();
  useMusicExplorerDrops();

  const byId = useMemo(() => new Map(playlists.map((p) => [p.record.id, p])), [playlists]);
  const shownIds = useMemo(() => playlists.map((p) => p.record.id), [playlists]);

  const reorder = (shown: string[], movedId: string) => {
    // The list may be filtered by search: place the playlist next to its new visible neighbour.
    const all = (listQuery ? sidebarPlaylists(records, libraryTracks, sort, "") : playlists).map((p) => p.record.id);
    for (const r of records) if (!all.includes(r.id)) all.push(r.id);
    const at = shown.indexOf(movedId);
    const next =
      at > 0 ? placeId(all, movedId, shown[at - 1]!, "after") : placeId(all, movedId, shown[at + 1] ?? movedId, "before");
    saveLibraryOrder(next);
    if (sort !== "custom") setSort("custom");
  };

  const merge = (id: string, targetId: string) => {
    const source = byId.get(id);
    const target = byId.get(targetId);
    if (!source || !target) return Promise.resolve();
    const art = source.coverFile ?? source.tracks[0] ?? null;
    return confirmAndMergeMusicPlaylists(id, targetId, {
      source: source.title,
      target: target.title,
      preview: art ? bestCoverPath(art) : null,
      detail: songs(source.tracks.length),
    });
  };

  const { listRef, x, y, drag, order, onPointerDown } = useLibraryDrag({ ids: shownIds, onReorder: reorder, onMerge: merge });
  const ordered = useMemo(() => {
    const rows = order.map((id) => byId.get(id)).filter((p) => p !== undefined);
    return rows.length === playlists.length ? rows : playlists;
  }, [order, byId, playlists]);

  const list = (
    <div
      ref={listRef}
      {...newDrop.attrs}
      data-view={collapsed ? undefined : view}
      data-rail={collapsed ? view : undefined}
      className={cn(
        "rf-lib-list relative flex-1 min-h-0 overflow-y-auto rf-scrollbar pb-2",
        drag?.phase === "dragging" && "cursor-grabbing [&_*]:!cursor-grabbing",
        collapsed ? "flex flex-col items-center px-1" : "px-2",
      )}
    >
      {showArtists ? (
        artists.map((artist) => (
          <ArtistItem
            view={view}
            key={artist.key}
            artist={artist}
            active={musicDetail?.kind === "artist" && musicDetail.key === artist.key}
            onClick={() => openMusicArtist(artist.key)}
          />
        ))
      ) : (
        <>
          {showLiked && (
            <LikedItem
              view={view}
              collapsed={collapsed}
              tracks={likedTracks}
              active={musicDetail?.kind === "liked"}
              playing={queueSource?.kind === "liked"}
              onOpen={() => openMusicLiked()}
              {...dropOn({ kind: "liked" }, () => openMusicLiked())}
            />
          )}
          <AnimatePresence initial={false} mode="popLayout">
            {ordered.map((playlist) => (
              <motion.div
                key={playlist.record.id}
                {...{ [LIBRARY_DRAG_ATTR]: playlist.record.id }}
                layout="position"
                className="shrink-0"
                animate={{ scale: drag?.mergeId === playlist.record.id ? 1.04 : 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={overlayPanelTransition}
              >
                <PlaylistItem
                  view={view}
                  collapsed={collapsed}
                  playlist={playlist}
                  active={musicDetail?.kind === "playlist" && musicDetail.id === playlist.record.id}
                  playing={playingPlaylist === playlist.record.title}
                  onOpen={() => openMusicPlaylist(playlist.record.id)}
                  {...dropOn({ kind: "playlist", record: playlist.record }, () => openMusicPlaylist(playlist.record.id))}
                  menuOpen={navMenu?.record.id === playlist.record.id}
                  onMenu={setNavMenu}
                  dragging={drag?.id === playlist.record.id && drag.phase !== "landing"}
                  mergeTarget={drag?.mergeId === playlist.record.id}
                  onPointerDown={(e) => onPointerDown(e, playlist.record.id)}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </>
      )}
      <MusicPlaylistNavMenu menu={navMenu} onClose={() => setNavMenu(null)} />
      <MusicAddSongsDialog
        request={adding.request}
        onClose={adding.close}
        onAdd={(files) => adding.request && adding.add(adding.request.target, files)}
      />
      <LibraryDragChip
        drag={drag}
        playlist={drag ? byId.get(drag.id) : undefined}
        mergeTitle={drag?.mergeId ? (byId.get(drag.mergeId)?.title ?? null) : null}
        collapsed={collapsed}
        view={view}
        x={x}
        y={y}
      />
      {!collapsed && listQuery.trim() && !showLiked && playlists.length === 0 && artists.length === 0 && (
        <p className="px-2 pt-3 text-sm text-white/60">Couldn't find "{listQuery.trim()}"</p>
      )}
      {!collapsed && !listQuery.trim() && !showArtists && records.length === 0 && (
        <div className="mx-2 mt-2 rounded-[14px] bg-white/[0.05] p-1">
          <div className="rounded-[10px] bg-[color:var(--music-surface)] p-4">
            <p className="text-sm font-bold text-white">Create your first playlist</p>
            <p className="mt-1 text-sm text-white/70">It's easy, press Create or right-click any song.</p>
          </div>
        </div>
      )}
    </div>
  );

  if (collapsed) return list;

  return (
    <div className="flex flex-col min-h-0 flex-1">
      <LibraryHeader
        filter={filter}
        onFilter={setFilter}
        sort={sort}
        onSort={setSort}
        view={view}
        onView={setView}
        query={query}
        onQuery={setQuery}
      />
      {list}
    </div>
  );
}
