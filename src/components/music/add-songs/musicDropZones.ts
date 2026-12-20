import { useEffect, useId, useRef } from "react";
import type { MusicDropZone } from "./musicPointerDrag";

export const MUSIC_DROP_ATTR = "data-music-drop";

// One registry per page: the dev server can load this module under two URLs (and hot reload
// swaps it), and drag sources and drop rows must still meet.
const ZONES_KEY = "__rfMusicDropZones";
const zones: Map<string, MusicDropZone> = ((globalThis as Record<string, unknown>)[ZONES_KEY] ??=
  new Map()) as Map<string, MusicDropZone>;
const SEQ_KEY = "__rfMusicDropZoneSeq";
const zoneSeq = ((globalThis as Record<string, unknown>)[SEQ_KEY] ??= { next: 1, of: new WeakMap() }) as {
  next: number;
  of: WeakMap<MusicDropZone, number>;
};

/**
 * Registers the element carrying `{[MUSIC_DROP_ATTR]: id}` as a drop zone. Handlers are read
 * through a ref, so the zone never re-registers and callers need not memoize them.
 */
export function useMusicDropZone(zone: MusicDropZone): string {
  const id = useId();
  const live = useRef(zone);
  live.current = zone;
  useEffect(() => {
    const entry: MusicDropZone = {
      accepts: (p) => live.current.accepts(p),
      drop: (p, mods) => live.current.drop(p, mods),
      setOver: (over) => live.current.setOver?.(over),
      blocks: (p) => !!live.current.blocks?.(p),
      get label() {
        return live.current.label;
      },
      get spring() {
        return live.current.spring;
      },
      get dropFiles() {
        return live.current.dropFiles;
      },
      get dropImage() {
        return live.current.dropImage;
      },
      takeVideos: (files) => !!live.current.takeVideos?.(files),
      dropVideos: (files) => live.current.dropVideos?.(files),
      videoLabel: (files) => live.current.videoLabel?.(files),
    };
    zones.set(id, entry);
    zoneSeq.of.set(entry, zoneSeq.next++);
    return () => {
      if (zones.get(id) === entry) zones.delete(id);
    };
  }, [id]);
  return id;
}

/**
 * Puts the view back after a drag that spring-loaded a page, unless the drop landed on what it
 * opened: a sprung row, or a zone that mounted after the first spring (the page and its rows).
 */
export function musicSpringTracker() {
  let undo: (() => void) | null = null;
  let since = 0;
  const sprung = new Set<MusicDropZone>();
  return {
    fire(zone: MusicDropZone) {
      const back = zone.spring?.();
      sprung.add(zone);
      // Only the first undo counts: it returns to the page the drag started on.
      if (!undo && back) {
        undo = back;
        since = zoneSeq.next;
      }
    },
    settle(landed: MusicDropZone | null) {
      const back = undo;
      const keep = !!landed && (sprung.has(landed) || (zoneSeq.of.get(landed) ?? 0) >= since);
      undo = null;
      sprung.clear();
      if (back && !keep) back();
    },
  };
}

// A zone that turns the payload down passes it to the zone around it (cover, then playlist view),
// unless it also blocks it.
export function zoneFrom(
  hit: Element | null,
  take: (z: MusicDropZone) => boolean,
  stop?: (z: MusicDropZone) => boolean,
): MusicDropZone | null {
  let el = hit?.closest(`[${MUSIC_DROP_ATTR}]`);
  while (el) {
    const z = zones.get(el.getAttribute(MUSIC_DROP_ATTR) ?? "");
    if (z && take(z)) return z;
    if (z && stop?.(z)) return null;
    el = el.parentElement?.closest(`[${MUSIC_DROP_ATTR}]`);
  }
  return null;
}

export function musicZoneAt(x: number, y: number, take: (z: MusicDropZone) => boolean): MusicDropZone | null {
  return zoneFrom(document.elementFromPoint(x, y), take);
}
