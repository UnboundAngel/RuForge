import { useEffect, useId, useRef, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from "react";
import { buildMusicDragGhost, type MusicDragGhost } from "../musicDragImage";
import type { MusicCollection } from "./musicCollectionDrag";
import type { ExplorerDrop } from "./musicFileDrop";

export type MusicDragPayload =
  | {
      kind: "paths";
      paths: string[];
      /** Dragged from a playlist that can be reordered, so its own rows take it. */
      reorder?: boolean;
      /** The playlist the songs were dragged out of; Alt on drop moves them instead of adding. */
      fromPlaylistId?: string;
      /** Folder the songs were dropped from in File Explorer; names a playlist made from them. */
      title?: string;
    }
  | { kind: "collection"; collection: MusicCollection };

export type MusicDragMods = { alt: boolean };

/** Opens what the zone stands for; returns how to put the view back. */
export type MusicSpring = () => (() => void) | void;

export type MusicDropZone = {
  accepts: (payload: MusicDragPayload) => boolean;
  drop: (payload: MusicDragPayload, mods: MusicDragMods) => void;
  setOver?: (over: boolean) => void;
  /** Turns the payload away and keeps the zones around it from taking it instead. */
  blocks?: (payload: MusicDragPayload) => boolean;
  /** Shown on the drag card while it is over the zone ("Add to Road trip", "Already in Road trip"). */
  label?: string | ((payload: MusicDragPayload, mods: MusicDragMods) => string | undefined);
  /** Runs once the card rests on the zone for MUSIC_SPRING_MS (opens the playlist under it). */
  spring?: MusicSpring;
  /** Takes a File Explorer drop before `drop` sees it as paths; true when it handled it. */
  dropFiles?: (drop: ExplorerDrop) => boolean;
  dropImage?: (path: string, x: number, y: number) => void;
};

export type MusicDragStart = {
  payload: MusicDragPayload;
  ghost: MusicDragGhost;
  /** Runs after the drop (or cancel), so drop handlers still see the drag's state. */
  onEnd?: () => void;
};

export const MUSIC_DROP_ATTR = "data-music-drop";

const THRESHOLD_PX = 5;
const CURSOR_OFFSET = 14;
const EDGE_PX = 48;
const EDGE_SPEED = 14;
export const MUSIC_SPRING_MS = 700;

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
let dragging = false;
let dropOrigin: DOMRect | null = null;
/** Where the drag card's cover sat when it was released, so a drop can fly it into place. */
export const musicDropOrigin = () => dropOrigin;
let activePayload: MusicDragPayload | null = null;
const activeListeners = new Set<() => void>();

function setActivePayload(payload: MusicDragPayload | null) {
  activePayload = payload;
  activeListeners.forEach((l) => l());
}

function subscribeActive(listener: () => void) {
  activeListeners.add(listener);
  return () => {
    activeListeners.delete(listener);
  };
}

/** What is being dragged right now, so drop areas can show themselves only while it matters. */
export function useMusicDragPayload(): MusicDragPayload | null {
  return useSyncExternalStore(subscribeActive, () => activePayload);
}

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
function zoneFrom(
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

/** Files hovering from File Explorer show the drag-only targets (queue cards, Create hint). */
export function setMusicFileDragPayload(payload: MusicDragPayload | null) {
  if (dragging || activePayload === payload) return;
  setActivePayload(payload);
}

function scrollParent(el: Element | null): HTMLElement | null {
  for (let node = el; node && node !== document.body; node = node.parentElement) {
    if (!(node instanceof HTMLElement) || node.scrollHeight <= node.clientHeight) continue;
    const { overflowY } = getComputedStyle(node);
    if (overflowY === "auto" || overflowY === "scroll") return node;
  }
  return null;
}

/**
 * Starts a music drag from a pointerdown. Native HTML5 drag runs through WebView2's OLE loop,
 * which delivers dragover late and in bursts, so the card trailed the cursor; pointer events
 * arrive every frame. `start` runs once the pointer passes the threshold; null cancels.
 */
export function beginMusicPointerDrag(e: ReactPointerEvent, start: () => MusicDragStart | null): void {
  if (e.button !== 0 || dragging) return;
  const source = e.currentTarget as HTMLElement;
  const pointerId = e.pointerId;
  const x0 = e.clientX;
  const y0 = e.clientY;
  let x = x0;
  let y = y0;
  let frame = 0;
  let session: {
    start: MusicDragStart;
    ghost: HTMLElement;
    /** The card's second line, which names the drop target while over one. */
    sub: HTMLElement;
    subText: string;
    over: MusicDropZone | null;
    hit: Element | null;
    scroller: HTMLElement | null;
    /** Escape pressed: the drag lingers only to eat the release's click. */
    cancelled: boolean;
    mods: MusicDragMods;
    springTimer: number;
    springs: ReturnType<typeof musicSpringTracker>;
  } | null = null;

  const showLabel = () => {
    if (!session) return;
    const { over, start: s, mods } = session;
    const raw = over?.label;
    const hint = typeof raw === "function" ? raw(s.payload, mods) : raw;
    session.sub.textContent = hint ?? session.subText;
    session.sub.classList.toggle("rf-music-drag-ghost-hint", !!hint);
  };

  const setOver = (zone: MusicDropZone | null) => {
    if (!session || zone === session.over) return;
    session.over?.setOver?.(false);
    session.over = zone;
    zone?.setOver?.(true);
    window.clearTimeout(session.springTimer);
    session.springTimer = 0;
    if (zone?.spring) {
      session.springTimer = window.setTimeout(() => {
        if (session?.over === zone && !session.cancelled) session.springs.fire(zone);
      }, MUSIC_SPRING_MS);
    }
    showLabel();
  };

  const setAlt = (alt: boolean) => {
    if (!session || session.mods.alt === alt) return;
    session.mods = { alt };
    showLabel();
  };

  const resolve = () => {
    if (!session || session.cancelled) return;
    const hit = document.elementFromPoint(x, y);
    if (hit === session.hit) return;
    session.hit = hit;
    session.scroller = scrollParent(hit);
    const payload = session.start.payload;
    setOver(zoneFrom(hit, (z) => z.accepts(payload), (z) => !!z.blocks?.(payload)));
  };

  const tick = () => {
    frame = 0;
    if (!session || session.cancelled) return;
    session.ghost.style.transform = `translate(${x + CURSOR_OFFSET}px, ${y + CURSOR_OFFSET}px)`;
    resolve();
    const scroller = session.scroller;
    if (!scroller) return;
    const box = scroller.getBoundingClientRect();
    const dy = y < box.top + EDGE_PX ? -EDGE_SPEED : y > box.bottom - EDGE_PX ? EDGE_SPEED : 0;
    if (dy === 0) return;
    scroller.scrollTop += dy;
    // The rows under a still cursor change as the list scrolls.
    session.hit = null;
    frame = requestAnimationFrame(tick);
  };

  const begin = (): boolean => {
    const s = start();
    if (!s) return false;
    const ghost = buildMusicDragGhost(s.ghost);
    document.body.appendChild(ghost);
    document.documentElement.classList.add("rf-music-pointer-dragging");
    window.getSelection()?.removeAllRanges();
    // Keeps the release reaching us when it happens outside the window.
    try {
      source.setPointerCapture(pointerId);
    } catch {
      // The source already left the DOM; window listeners still see the release inside the app.
    }
    const sub = ghost.querySelector<HTMLElement>(".rf-music-drag-ghost-artist") ?? ghost;
    session = { start: s, ghost, sub, subText: sub.textContent ?? "", over: null, hit: null, scroller: null, cancelled: false, mods: { alt: false }, springTimer: 0, springs: musicSpringTracker() };
    dragging = true;
    setActivePayload(s.payload);
    return true;
  };

  const swallowClick = (ev: MouseEvent) => {
    ev.stopPropagation();
    ev.preventDefault();
  };

  const finish = (drop: boolean) => {
    window.removeEventListener("pointermove", onMove, true);
    window.removeEventListener("pointerup", onUp, true);
    window.removeEventListener("pointercancel", onCancel, true);
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("keyup", onKeyUp, true);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (!session) return;
    const { start: s, ghost, over, cancelled, mods, springTimer, springs } = session;
    const landed = drop && over && !cancelled ? over : null;
    window.clearTimeout(springTimer);
    session = null;
    dragging = false;
    setActivePayload(null);
    over?.setOver?.(false);
    dropOrigin = ghost.querySelector("img")?.getBoundingClientRect() ?? null;
    ghost.remove();
    document.documentElement.classList.remove("rf-music-pointer-dragging");
    // The release would also click the card the drag started on.
    window.addEventListener("click", swallowClick, { capture: true, once: true });
    window.setTimeout(() => window.removeEventListener("click", swallowClick, true), 0);
    try {
      landed?.drop(s.payload, mods);
    } finally {
      springs.settle(landed);
      s.onEnd?.();
    }
  };

  function onMove(ev: PointerEvent) {
    if (ev.pointerId !== pointerId) return;
    if (ev.buttons === 0) {
      finish(false);
      return;
    }
    x = ev.clientX;
    y = ev.clientY;
    setAlt(ev.altKey);
    if (!session) {
      if (Math.hypot(x - x0, y - y0) < THRESHOLD_PX) return;
      if (!begin()) {
        finish(false);
        return;
      }
    }
    if (!frame) frame = requestAnimationFrame(tick);
  }

  function onUp(ev: PointerEvent) {
    if (ev.pointerId !== pointerId) return;
    x = ev.clientX;
    y = ev.clientY;
    if (session && !session.cancelled) {
      session.hit = null;
      resolve();
    }
    finish(true);
  }

  function onCancel(ev: PointerEvent) {
    if (ev.pointerId === pointerId) finish(false);
  }

  function onKey(ev: KeyboardEvent) {
    if (!session) return;
    if (ev.key === "Alt") {
      // Alt switches add to move mid-drag; it must not also open the radial menu.
      ev.preventDefault();
      ev.stopImmediatePropagation();
      setAlt(true);
      return;
    }
    if (ev.key !== "Escape") return;
    ev.preventDefault();
    ev.stopPropagation();
    setOver(null);
    session.cancelled = true;
    session.springs.settle(null);
    session.ghost.remove();
    setActivePayload(null);
  }

  function onKeyUp(ev: KeyboardEvent) {
    if (!session || ev.key !== "Alt") return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    setAlt(false);
  }

  window.addEventListener("pointermove", onMove, true);
  window.addEventListener("pointerup", onUp, true);
  window.addEventListener("pointercancel", onCancel, true);
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("keyup", onKeyUp, true);
}
