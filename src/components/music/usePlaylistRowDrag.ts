import { useCallback, useEffect, useRef, useState } from "react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { isTypingTarget } from "@/hooks/useHotkeys";
import { mediaPathKey } from "@/lib/mediaPathMatch";
import type { VirtualPlaylistRecord } from "@/virtualPlaylists";
import type { MediaFile } from "@/types";
import { musicTracksDragGhost } from "./musicDragImage";
import type { MusicDragMods, MusicDragPayload, MusicDragStart } from "./add-songs/musicPointerDrag";
import type { MusicPathsDrop } from "./add-songs/useMusicDropTarget";
import { recordPathKeys } from "./add-songs/musicAddTarget";
import { placePathsInPlaylist } from "./musicPlaylistEdits";
import { songs } from "./library-sidebar/songCount";

export type RowSelectMods = { toggle: boolean; range: boolean };

const freshFor = (record: VirtualPlaylistRecord, paths: string[]) => {
  const have = recordPathKeys(record);
  return paths.filter((p) => !have.has(mediaPathKey(p)));
};

/**
 * Selection, dragging and dropping for a playlist's rows. Ctrl-click and Shift-click pick several
 * songs that then drag together; songs dropped on a row land right there when the list is in
 * custom order, whether they came from this playlist, another one, or anywhere else in Music.
 */
export function usePlaylistRowDrag({
  record,
  shown,
  positional,
}: {
  record: VirtualPlaylistRecord | null;
  shown: MediaFile[];
  /** Custom order with no search: a drop position means something. */
  positional: boolean;
}) {
  const addToVirtualPlaylist = useRuforgeStore((s) => s.addToVirtualPlaylist);
  const removePaths = useRuforgeStore((s) => s.removePathsFromVirtualPlaylist);
  const notify = useRuforgeStore((s) => s.notify);
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
  const [dragPaths, setDragPaths] = useState<string[] | null>(null);
  const [dropPath, setDropPath] = useState<string | null>(null);
  const anchor = useRef<string | null>(null);

  const live = useRef({ record, shown, positional, selected, dragPaths });
  live.current = { record, shown, positional, selected, dragPaths };

  const recordId = record?.id;
  useEffect(() => {
    setSelected(new Set());
    anchor.current = null;
  }, [recordId]);

  useEffect(() => {
    if (selected.size === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || isTypingTarget()) return;
      setSelected(new Set());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected.size]);

  /** Returns true when the click only changed the selection and must not start playback. */
  const select = useCallback((path: string, mods: RowSelectMods): boolean => {
    const { shown, selected } = live.current;
    if (mods.range && anchor.current) {
      const a = shown.findIndex((t) => t.path === anchor.current);
      const b = shown.findIndex((t) => t.path === path);
      if (a >= 0 && b >= 0) {
        const [lo, hi] = a < b ? [a, b] : [b, a];
        setSelected(new Set(shown.slice(lo, hi + 1).map((t) => t.path)));
        return true;
      }
    }
    anchor.current = path;
    if (mods.toggle) {
      const next = new Set(selected);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      setSelected(next);
      return true;
    }
    setSelected(new Set([path]));
    return false;
  }, []);

  const endDrag = useCallback(() => {
    setDragPaths(null);
    setDropPath(null);
  }, []);

  const dragStart = useCallback((file: MediaFile): MusicDragStart | null => {
    const { record, shown, positional, selected } = live.current;
    if (!record) return null;
    // Dragging a row outside the selection takes just that row, like Spotify.
    const files = selected.has(file.path) && selected.size > 1 ? shown.filter((t) => selected.has(t.path)) : [file];
    const paths = files.map((f) => f.path);
    setDragPaths(paths);
    return {
      payload: { kind: "paths", paths, reorder: positional, fromPlaylistId: record.id },
      ghost: musicTracksDragGhost(files),
      onEnd: endDrag,
    };
  }, [endDrag]);

  const rowOver = useCallback((path: string, over: boolean) => {
    if (over) setDropPath(path);
    else setDropPath((p) => (p === path ? null : p));
  }, []);

  /** Where a block dropped on `target` goes: after it when dragged down from above, else before. */
  const beforePathFor = (target: string | null, moving: string[]): string | null => {
    const { shown, dragPaths } = live.current;
    if (!target) return null;
    const ti = shown.findIndex((t) => t.path === target);
    const from = dragPaths ? shown.findIndex((t) => t.path === dragPaths[0]) : -1;
    if (from < 0 || from > ti) return target;
    const after = shown.slice(ti + 1).find((t) => !moving.includes(t.path));
    return after?.path ?? null;
  };

  const dropAt = useCallback((target: string | null, p: MusicPathsDrop, mods: MusicDragMods) => {
    const { record, positional } = live.current;
    if (!record) return;
    const own = p.fromPlaylistId === record.id;
    const moveFrom = mods.alt && p.fromPlaylistId && !own ? p.fromPlaylistId : null;
    if (own) {
      if (positional && target && !p.paths.includes(target)) placePathsInPlaylist(record.id, p.paths, beforePathFor(target, p.paths));
      return;
    }
    const fresh = freshFor(record, p.paths);
    if (fresh.length === 0 && !moveFrom) {
      notify(`Already in ${record.title}`);
      return;
    }
    const placed = moveFrom ? p.paths : fresh;
    if (positional) placePathsInPlaylist(record.id, placed, beforePathFor(target, placed));
    else addToVirtualPlaylist(record.id, placed);
    if (moveFrom) {
      removePaths(moveFrom, p.paths);
      notify(`Moved ${songs(p.paths.length)} to ${record.title}`);
    } else {
      notify(`Added ${songs(fresh.length)} to ${record.title}`);
    }
  }, [addToVirtualPlaylist, removePaths, notify]);

  const rowLabel = useCallback((p: MusicDragPayload, mods: MusicDragMods): string | undefined => {
    const { record } = live.current;
    if (!record || p.kind !== "paths" || p.fromPlaylistId === record.id) return undefined;
    if (mods.alt && p.fromPlaylistId) return `Move to ${record.title}`;
    const fresh = freshFor(record, p.paths);
    if (fresh.length === 0) return `Already in ${record.title}`;
    return fresh.length < p.paths.length ? `Add ${fresh.length} new to ${record.title}` : `Add to ${record.title}`;
  }, []);

  /** The accent line on the row a drop would land next to. */
  const indicatorFor = (path: string, index: number): "above" | "below" | null => {
    if (!positional || dropPath !== path) return null;
    if (!dragPaths) return "above";
    if (dragPaths.includes(path)) return null;
    const from = shown.findIndex((t) => t.path === dragPaths[0]);
    return from >= 0 && from < index ? "below" : "above";
  };

  return { selected, dragPaths, select, dragStart, rowOver, dropAt, rowLabel, indicatorFor, clearSelection: () => setSelected(new Set()) };
}
