import { useSyncExternalStore, type PointerEvent as ReactPointerEvent } from "react";
import { buildMusicDragGhost, type MusicDragGhost } from "../musicDragImage";
import type { MusicCollection } from "./musicCollectionDrag";
import type { ExplorerDrop } from "./musicFileDrop";
import { filesToHandOff, outsideWindow, scrollParent } from "./musicDragSupport";
import { followMusicDragReturn } from "./musicDragReturn";
import { musicSpringTracker, zoneFrom } from "./musicDropZones";
import { dragMoveKey } from "@/lib/shortcutLabels";
import { prepareDragCard, startLibraryFileDrag, warmDragCard } from "@/lib/fileDragOut";
import { isLinuxPlatform } from "@/platformPaths";
import type { MediaFile } from "@/types";

export type MusicDragPayload =
  | {
      kind: "paths";
      paths: string[];
      /** Dragged from a playlist that can be reordered, so its own rows take it. */
      reorder?: boolean;
      /** The playlist the songs were dragged out of; the move key (Alt, Shift on Linux) on drop moves them instead of adding. */
      fromPlaylistId?: string;
      /** Folder the songs were dropped from in File Explorer; names a playlist made from them. */
      title?: string;
    }
  | { kind: "collection"; collection: MusicCollection };

/** Library videos ride the same engine, but only zones with `takeVideos` (tags) ever see them. */
type VideoDragPayload = { kind: "videos"; files: MediaFile[] };
export type DragPayload = MusicDragPayload | VideoDragPayload;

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
  takeVideos?: (files: MediaFile[]) => boolean;
  dropVideos?: (files: MediaFile[]) => void;
  videoLabel?: (files: MediaFile[]) => string | undefined;
};

export type MusicDragStart = {
  payload: DragPayload;
  ghost: MusicDragGhost;
  /** Runs after the drop (or cancel), so drop handlers still see the drag's state. */
  onEnd?: () => void;
};

export { MUSIC_DROP_ATTR, musicSpringTracker, musicZoneAt, useMusicDropZone } from "./musicDropZones";

const THRESHOLD_PX = 5;
const CURSOR_OFFSET = 14;
const EDGE_PX = 48;
const EDGE_SPEED = 14;
export const MUSIC_SPRING_MS = 700;
/** How long after a Linux drag-out the click from the view's stand-in button release is eaten. */
const STRAY_CLICK_MS = 300;

const moveKeyHeld = (ev: MouseEvent) => (dragMoveKey() === "Shift" ? ev.shiftKey : ev.altKey);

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

/** Files hovering from File Explorer show the drag-only targets (queue cards, Create hint). */
export function setMusicFileDragPayload(payload: MusicDragPayload | null) {
  if (dragging || activePayload === payload) return;
  setActivePayload(payload);
}

/**
 * Starts a music drag from a pointerdown. Native HTML5 drag runs through WebView2's OLE loop,
 * which delivers dragover late and in bursts, so the card trailed the cursor; pointer events
 * arrive every frame. `start` runs once the pointer passes the threshold; null cancels.
 * `carriesFiles` is false for drags that can never leave the window as files, so they skip
 * loading the card window.
 */
export function beginMusicPointerDrag(
  e: ReactPointerEvent,
  start: () => MusicDragStart | null,
  carriesFiles = true,
): void {
  if (e.button !== 0 || dragging) return;
  if (carriesFiles) warmDragCard();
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
    const p = s.payload;
    const raw = over?.label;
    const hint =
      p.kind === "videos" ? over?.videoLabel?.(p.files) : typeof raw === "function" ? raw(p, mods) : raw;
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
    const p = session.start.payload;
    setOver(
      p.kind === "videos"
        ? zoneFrom(hit, (z) => !!z.takeVideos?.(p.files))
        : zoneFrom(hit, (z) => z.accepts(p), (z) => !!z.blocks?.(p)),
    );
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
    if (filesToHandOff(s.payload).length) {
      void prepareDragCard(s.ghost).catch((err) => console.warn("[drag-out] card window failed", err));
    }
    // Music drop areas that appear mid-drag (queue cards, Create hint) have nothing for videos.
    if (s.payload.kind !== "videos") setActivePayload(s.payload);
    return true;
  };

  const swallowClick = (ev: MouseEvent) => {
    ev.stopPropagation();
    ev.preventDefault();
  };

  const stopListening = () => {
    window.removeEventListener("pointermove", onMove, true);
    window.removeEventListener("pointerup", onUp, true);
    window.removeEventListener("pointercancel", onCancel, true);
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("keyup", onKeyUp, true);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  };

  const finish = (drop: boolean) => {
    stopListening();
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
      if (s.payload.kind === "videos") landed?.dropVideos?.(s.payload.files);
      else landed?.drop(s.payload, mods);
    } finally {
      springs.settle(landed);
      s.onEnd?.();
    }
  };

  const dropAt = (px: number, py: number) => {
    x = px;
    y = py;
    if (session && !session.cancelled) {
      session.hit = null;
      resolve();
    }
    finish(true);
  };

  // Out of the window GTK draws the card and nothing on the page is under the drag.
  const park = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (!session) return;
    setOver(null);
    session.hit = null;
    session.ghost.remove();
    setActivePayload(null);
  };

  const swallowStray = (ev: MouseEvent) => swallowClick(ev);

  const returnOver = (ev: DragEvent): boolean => {
    if (!session) return false;
    if (!session.ghost.isConnected) {
      document.body.appendChild(session.ghost);
      if (session.start.payload.kind !== "videos") setActivePayload(session.start.payload);
    }
    x = ev.clientX;
    y = ev.clientY;
    setAlt(moveKeyHeld(ev));
    if (frame) cancelAnimationFrame(frame);
    tick();
    return !!session.over;
  };

  const returnDrop = (ev: DragEvent) => {
    setAlt(moveKeyHeld(ev));
    dropAt(ev.clientX, ev.clientY);
  };

  // Linux: the session stays open behind the GTK drag, so carrying the songs back in resumes it.
  // The view's stand-in button release at the drag's end would click the row the drag started on.
  const followReturn = () => {
    stopListening();
    park();
    document.documentElement.classList.remove("rf-music-pointer-dragging");
    window.addEventListener("click", swallowStray, true);
    const stop = followMusicDragReturn({ over: returnOver, leave: park, drop: returnDrop });
    return () => {
      stop();
      finish(false);
      window.setTimeout(() => window.removeEventListener("click", swallowStray, true), STRAY_CLICK_MS);
    };
  };

  // Pointer capture keeps moves coming past the window edge. There the in-app drag ends and an OS
  // file drag takes over while the button is still down, so the drop lands in the other app.
  const handOff = (): boolean => {
    if (!session || session.cancelled) return false;
    const paths = filesToHandOff(session.start.payload);
    if (!paths.length) return false;
    try {
      source.releasePointerCapture(pointerId);
    } catch {
      // Capture was already gone; the OS drag takes the mouse either way.
    }
    const ended = isLinuxPlatform() ? followReturn() : null;
    if (!ended) finish(false);
    void startLibraryFileDrag(paths)
      .catch((err) => {
        console.warn("[drag-out] native drag failed", err);
        // Rust words its refusals for people (too many files, files gone from the library).
        // Loaded lazily: the store reads localStorage at import, which node tests of this module lack.
        if (typeof err === "string") {
          void import("@/store/ruforgeStore").then(({ useRuforgeStore }) => useRuforgeStore.getState().notify(err, "error"));
        }
      })
      .finally(() => ended?.());
    return true;
  };

  function onMove(ev: PointerEvent) {
    if (ev.pointerId !== pointerId) return;
    if (ev.buttons === 0) {
      finish(false);
      return;
    }
    x = ev.clientX;
    y = ev.clientY;
    setAlt(moveKeyHeld(ev));
    if (!session) {
      if (Math.hypot(x - x0, y - y0) < THRESHOLD_PX) return;
      if (!begin()) {
        finish(false);
        return;
      }
    }
    if (outsideWindow(x, y) && handOff()) return;
    if (!frame) frame = requestAnimationFrame(tick);
  }

  function onUp(ev: PointerEvent) {
    if (ev.pointerId === pointerId) dropAt(ev.clientX, ev.clientY);
  }

  function onCancel(ev: PointerEvent) {
    if (ev.pointerId === pointerId) finish(false);
  }

  function onKey(ev: KeyboardEvent) {
    if (!session) return;
    if (ev.key === dragMoveKey()) {
      // Alt switches add to move mid-drag; it must not also open the radial menu.
      if (ev.key === "Alt") {
        ev.preventDefault();
        ev.stopImmediatePropagation();
      }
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
    if (!session || ev.key !== dragMoveKey()) return;
    if (ev.key === "Alt") {
      ev.preventDefault();
      ev.stopImmediatePropagation();
    }
    setAlt(false);
  }

  window.addEventListener("pointermove", onMove, true);
  window.addEventListener("pointerup", onUp, true);
  window.addEventListener("pointercancel", onCancel, true);
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("keyup", onKeyUp, true);
}
