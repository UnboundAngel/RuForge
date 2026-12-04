import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useOptionalMainAudioPlayback } from "@/playback/mainAudioPlaybackContext";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { mediaPathKey } from "@/lib/mediaPathMatch";
import { DEFAULT_MUSIC_PLAYLIST_TITLE } from "@/virtualPlaylists";
import { splitAlbumTitle } from "@/lib/playlistDisplayTitle";
import { openPlaylistImportInto } from "@/playlistImport/importSession";
import type { MediaFile } from "@/types";
import { MusicRowContextMenu, type MusicRowContextMenuState } from "./MusicRowContextMenu";
import { useQueueSourcePlayback } from "./useActiveQueueSource";
import { musicQueueSource, type MusicQueueSource } from "./musicQueueSource";
import { playlistCoverFile, resolveMusicPlaylistTracks } from "./musicPlaylists";
import { useMusicLibraryTracks, useMusicPlaylistRecords } from "./useMusicPlaylists";
import { MusicPlaylistHeader } from "./MusicPlaylistHeader";
import { MusicPlaylistColumnHeader, MusicPlaylistTrackRow } from "./MusicPlaylistTrackRow";
import { MusicPlaylistActionBar } from "./MusicPlaylistActionBar";
import { MusicPlaylistEditDetails } from "./MusicPlaylistEditDetails";
import { useExportPlaylistM3u8 } from "./useMusicPlaylistM3u8";
import { confirmDeleteMusicPlaylist } from "./musicPlaylistDelete";
import {
  addedAtLookup,
  filterPlaylistTracks,
  nextSortOnHeaderClick,
  readPlaylistViewPrefs,
  sortPlaylistTracks,
  writePlaylistViewPrefs,
  type PlaylistViewPrefs,
} from "./musicPlaylistSort";
import { MusicPlaylistFinder } from "./MusicPlaylistFinder";
import { usePlaylistRowDrag } from "./usePlaylistRowDrag";
import { MUSIC_DROP_ATTR, useMusicDropZone } from "./add-songs/musicPointerDrag";
import { MusicPlaylistMissing } from "./MusicPlaylistMissing";
import { matchMovedSongs } from "./musicRelink";
import { relinkPlaylistPaths } from "./musicPlaylistEdits";

type Props = {
  playlistId: string;
  onPlayFile: (
    file: MediaFile,
    playlist: MediaFile[],
    source: MusicQueueSource,
    opts?: { shuffle?: boolean },
  ) => void;
  onBack: () => void;
};

const UNTOUCHED_TITLE = new RegExp(`^${DEFAULT_MUSIC_PLAYLIST_TITLE} #\\d+$`);

export function MusicPlaylistView({ playlistId, onPlayFile, onBack }: Props) {
  const playingFile = useRuforgeStore((s) => s.playingFile);
  const renameVirtualPlaylist = useRuforgeStore((s) => s.renameVirtualPlaylist);
  const updateVirtualPlaylistDetails = useRuforgeStore((s) => s.updateVirtualPlaylistDetails);
  const exportM3u8 = useExportPlaylistM3u8();
  const deleteVirtualPlaylist = useRuforgeStore((s) => s.deleteVirtualPlaylist);
  const addToVirtualPlaylist = useRuforgeStore((s) => s.addToVirtualPlaylist);
  const removePathsFromVirtualPlaylist = useRuforgeStore((s) => s.removePathsFromVirtualPlaylist);
  const enqueueManualQueue = useRuforgeStore((s) => s.enqueueManualQueue);
  const setVirtualPlaylistThumbnail = useRuforgeStore((s) => s.setVirtualPlaylistThumbnail);
  const notify = useRuforgeStore((s) => s.notify);
  const libraryTracks = useMusicLibraryTracks();
  const playlists = useMusicPlaylistRecords();
  const record = playlists.find((p) => p.id === playlistId) ?? null;
  const title = record?.title;
  const source = useMemo(() => (title != null ? musicQueueSource("playlist", title) : null), [title]);
  const [menu, setMenu] = useState<MusicRowContextMenuState | null>(null);
  const [query, setQuery] = useState("");
  const [editFocus, setEditFocus] = useState<"title" | "description" | null>(null);
  const [prefs, setPrefsState] = useState<PlaylistViewPrefs>(() => readPlaylistViewPrefs(playlistId));

  useEffect(() => {
    setPrefsState(readPlaylistViewPrefs(playlistId));
    setQuery("");
  }, [playlistId]);

  const setPrefs = (next: PlaylistViewPrefs) => {
    setPrefsState(next);
    writePlaylistViewPrefs(playlistId, next);
  };

  const { tracks, missingPaths } = useMemo(
    () => (record ? resolveMusicPlaylistTracks(record, libraryTracks) : { tracks: [], missingPaths: [] }),
    [record, libraryTracks],
  );
  const coverFile = useMemo(
    () => (record ? playlistCoverFile(record, tracks, libraryTracks) : null),
    [record, tracks, libraryTracks],
  );

  const shown = useMemo(
    () => (record ? filterPlaylistTracks(sortPlaylistTracks(tracks, record, prefs.sort, prefs.desc), query) : []),
    [tracks, record, prefs.sort, prefs.desc, query],
  );
  const sourcePlayback = useQueueSourcePlayback(source, shown, onPlayFile);
  const playback = useOptionalMainAudioPlayback();
  const paused = playback?.paused ?? true;
  const addedAt = useMemo(() => (record ? addedAtLookup(record) : () => 0), [record]);
  const inPlaylist = useMemo(() => {
    const keys = new Set(record?.items.map((i) => mediaPathKey(i.path)));
    return (path: string) => keys.has(mediaPathKey(path));
  }, [record]);

  // The row handlers below never change identity, so memoized rows skip the playback
  // ticks (several per second) and drag hovers that re-render this view. They read
  // whatever is current through this ref instead of closing over it.
  const live = useRef({ record, source, shown, playback, playingFile, onPlayFile });
  live.current = { record, source, shown, playback, playingFile, onPlayFile };
  const reorderable = prefs.sort === "custom" && !prefs.desc && query.trim() === "";
  const rows = usePlaylistRowDrag({ record, shown, positional: reorderable });
  const viewDrop = useMusicDropZone({
    accepts: (p) => p.kind === "paths" && p.paths.length > 0 && p.fromPlaylistId !== record?.id,
    drop: (p, mods) => p.kind === "paths" && rows.dropAt(null, p, mods),
    label: rows.rowLabel,
    // A folder dropped while songs are missing is taken as where they moved, not as new songs.
    dropFiles: (drop) => {
      const moves = matchMovedSongs(missingPaths, drop.audio);
      if (moves.size === 0) return false;
      relinkPlaylistPaths(moves);
      notify(moves.size === 1 ? "Found 1 moved song" : `Found ${moves.size} moved songs`);
      return true;
    },
  });

  const playFile = useCallback((file: MediaFile) => {
    const { source, shown, onPlayFile } = live.current;
    if (source) onPlayFile(file, shown, source);
  }, []);
  const togglePlayFile = useCallback((file: MediaFile) => {
    const { playback, playingFile } = live.current;
    if (playingFile?.path === file.path && playback) playback.togglePlay();
    else playFile(file);
  }, [playFile]);
  const openRowMenu = useCallback((e: React.MouseEvent, file: MediaFile) => {
    const { record } = live.current;
    if (!record) return;
    setMenu({
      context: { kind: "song", file },
      x: e.clientX,
      y: e.clientY,
      onPlay: () => playFile(file),
      playlistId: record.id,
    });
  }, [playFile]);

  if (!record || !source) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-[color:var(--music-text-muted)]">
        This playlist no longer exists.
      </div>
    );
  }

  const untouched = record.items.length === 0 && UNTOUCHED_TITLE.test(record.title);

  const handleDelete = async () => {
    if (await confirmDeleteMusicPlaylist(record, tracks, coverFile)) deleteVirtualPlaylist(record.id);
  };

  const shownTitle = splitAlbumTitle(record.title);

  return (
    <div {...{ [MUSIC_DROP_ATTR]: viewDrop }} className="flex flex-col h-full overflow-y-auto rf-scrollbar">
      <MusicPlaylistHeader
        key={record.id}
        title={shownTitle.title}
        kindLabel={shownTitle.isAlbum ? "Album" : "Playlist"}
        description={record.description}
        onEditDescription={() => setEditFocus("description")}
        tracks={tracks}
        coverFile={coverFile}
        startEditing={untouched}
        onRename={(title) => renameVirtualPlaylist(record.id, title)}
        onBack={onBack}
        drag={{ kind: shownTitle.isAlbum ? "album" : "playlist", title: shownTitle.title, tracks, recordId: record.id }}
        onSetCover={(path) => setVirtualPlaylistThumbnail(record.id, path)}
      >
        <MusicPlaylistActionBar
          title={record.title}
          empty={tracks.length === 0}
          playing={sourcePlayback.playing}
          shuffleOn={sourcePlayback.shuffleOn}
          prefs={prefs}
          query={query}
          onPlay={sourcePlayback.play}
          onToggleShuffle={sourcePlayback.toggleShuffle}
          onAddToQueue={() => shown.forEach((t) => enqueueManualQueue(t.path))}
          onEditDetails={() => setEditFocus("title")}
          onImportScreenshots={() => void openPlaylistImportInto(record.id)}
          onExport={() => void exportM3u8(record.title, tracks)}
          onDelete={() => void handleDelete()}
          onPrefsChange={setPrefs}
          onQueryChange={setQuery}
        />
      </MusicPlaylistHeader>

      {tracks.length > 0 && (
        <div className="@container">
          <MusicPlaylistColumnHeader prefs={prefs} onSort={(key) => setPrefs(nextSortOnHeaderClick(prefs, key))} />
          <section className="px-6 pt-2">
            {shown.map((file, i) => (
              <MusicPlaylistTrackRow
                key={file.path}
                file={file}
                index={i}
                view={prefs.view}
                addedAt={addedAt(file.path)}
                isPlaying={playingFile?.path === file.path}
                showPause={playingFile?.path === file.path && !paused}
                selected={rows.selected.has(file.path)}
                menuOpen={menu?.context.kind === "song" && menu.context.file.path === file.path}
                dragging={rows.dragPaths?.includes(file.path) ?? false}
                dropIndicator={rows.indicatorFor(file.path, i)}
                onSelect={rows.select}
                onPlay={playFile}
                onPlayToggle={togglePlayFile}
                onContextMenu={openRowMenu}
                onDragStart={rows.dragStart}
                onRowOver={rows.rowOver}
                onRowDrop={rows.dropAt}
                rowLabel={rows.rowLabel}
              />
            ))}
            {shown.length === 0 && (
              <p className="py-10 text-center text-sm text-white/60">
                Nothing in this playlist matches &ldquo;{query.trim()}&rdquo;.
              </p>
            )}
          </section>
        </div>
      )}

      <MusicPlaylistMissing paths={missingPaths} onRemove={() => removePathsFromVirtualPlaylist(record.id, missingPaths)} />

      <MusicPlaylistFinder
        playlistId={record.id}
        libraryTracks={libraryTracks}
        playlistTracks={tracks}
        prominent={tracks.length === 0}
        autoFocus={tracks.length === 0 && !untouched}
        inPlaylist={inPlaylist}
        onAdd={(file) => addToVirtualPlaylist(record.id, [file.path])}
      />

      <MusicRowContextMenu menu={menu} onClose={() => setMenu(null)} />
      <MusicPlaylistEditDetails
        open={editFocus != null}
        focus={editFocus ?? "title"}
        title={record.title}
        description={record.description ?? ""}
        tracks={tracks}
        coverFile={coverFile}
        onSave={(details) => updateVirtualPlaylistDetails(record.id, details)}
        onClose={() => setEditFocus(null)}
      />
    </div>
  );
}
