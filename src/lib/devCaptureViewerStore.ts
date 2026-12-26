import { useEffect } from "react";
import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { listDevCaptures } from "./devCaptureIpc";
import { notifyDevCapturesChanged } from "./devCapturesEvents";
import type { DevCaptureEntry } from "./devCapturesTypes";

export type OpenOrigin = {
  kind: "grid" | "agent-row" | "island" | "toast" | "trigger" | "menu";
  el?: Element | null;
};

/** What the open morph starts from, read before the origin can unmount (the toast dismisses itself). */
type OriginSnapshot = {
  rect: DOMRect;
  radius: number;
  src: string | null;
  aspect: number | null;
};

type DevCaptureViewerState = {
  open: boolean;
  phase: "opening" | "open" | "closing";
  mode: "view" | "edit";
  list: DevCaptureEntry[];
  index: number;
  origin: OpenOrigin | null;
  /** Name the origin element shows, so the close morph returns to it only for that shot. */
  originName: string | null;
  originSnap: OriginSnapshot | null;
  keyYield: number;
};

export const useDevCaptureViewer = keepAcrossHmr(import.meta.hot, () =>
  create<DevCaptureViewerState>(() => ({
    open: false,
    phase: "opening",
    mode: "view",
    list: [],
    index: 0,
    origin: null,
    originName: null,
    originSnap: null,
    keyYield: 0,
  })),
);

function snapOrigin(el: Element | null | undefined): OriginSnapshot | null {
  if (!el?.isConnected) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return null;
  const media = el.matches("img,video") ? el : el.querySelector("img,video");
  let src: string | null = null;
  let aspect: number | null = null;
  if (media instanceof HTMLImageElement && media.naturalWidth > 0) {
    src = media.currentSrc || media.src;
    aspect = media.naturalWidth / media.naturalHeight;
  } else if (media instanceof HTMLVideoElement && media.videoWidth > 0) {
    aspect = media.videoWidth / media.videoHeight;
  }
  return { rect, radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, src, aspect };
}

/** Every way into a capture lands here, so it opens whether or not the Bug screenshots grid is mounted. */
export async function openDevCaptureByName(
  name: string,
  from: OpenOrigin,
  opts: { mode?: "view" | "edit" } = {},
): Promise<void> {
  const originSnap = snapOrigin(from.el);
  const notify = useRuforgeStore.getState().notify;
  let list: DevCaptureEntry[];
  try {
    list = await listDevCaptures();
  } catch (e) {
    notify(`Couldn't read Bug screenshots: ${String(e)}`, "error");
    return;
  }
  const index = list.findIndex((e) => e.name === name);
  if (index < 0) {
    notify("That shot isn't in Bug screenshots anymore", "error");
    // The grid may still show the deleted thumb; refresh it so the dead tile disappears.
    notifyDevCapturesChanged();
    return;
  }
  const mode = opts.mode ?? "view";
  const s = useDevCaptureViewer.getState();
  if (s.open && s.phase !== "closing") {
    guardDevCaptureEdit(() => useDevCaptureViewer.setState({ list, index, mode }));
    return;
  }
  useDevCaptureViewer.setState({
    open: true,
    phase: "opening",
    mode,
    list,
    index,
    origin: from,
    originName: name,
    originSnap,
    keyYield: 0,
  });
}

/** Starts the close; the host morphs out, then calls `finishCloseDevCaptureViewer`. */
export function closeDevCaptureViewer(): void {
  const s = useDevCaptureViewer.getState();
  if (s.open && s.phase !== "closing") useDevCaptureViewer.setState({ phase: "closing", mode: "view" });
}

export function finishCloseDevCaptureViewer(): void {
  useDevCaptureViewer.setState({ open: false, phase: "opening", mode: "view", origin: null, originSnap: null, keyYield: 0 });
}

export function markDevCaptureViewerOpen(): void {
  if (useDevCaptureViewer.getState().phase === "opening") useDevCaptureViewer.setState({ phase: "open" });
}

/** Ends do not wrap: returns false when `to` is out of range or already current. */
export function navigateDevCapture(to: number): boolean {
  const s = useDevCaptureViewer.getState();
  const next = Math.min(s.list.length - 1, Math.max(0, to));
  if (next === s.index || s.list.length === 0) return false;
  useDevCaptureViewer.setState({ index: next });
  return true;
}

export function setDevCaptureViewerMode(mode: "view" | "edit"): void {
  useDevCaptureViewer.setState({ mode });
}

/** Edit-last opens straight into markup, so leaving markup leaves the viewer too. */
export function leaveDevCaptureEditor(): void {
  if (useDevCaptureViewer.getState().origin?.kind === "trigger") closeDevCaptureViewer();
  else setDevCaptureViewerMode("view");
}

let editGuard: ((then: () => void) => void) | null = null;

/** The open markup editor registers its discard check; anything that would drop its marks runs through here. */
export function setDevCaptureEditGuard(guard: typeof editGuard): void {
  editGuard = guard;
}

export function guardDevCaptureEdit(then: () => void): void {
  if (editGuard) editGuard(then);
  else then();
}

function yieldKeys(delta: 1 | -1): void {
  useDevCaptureViewer.setState((s) => ({ keyYield: Math.max(0, s.keyYield + delta) }));
}

/** A menu or dialog inside the viewer owns Esc and arrows while open; the viewer's key owner steps aside. */
export function useYieldDevCaptureViewerKeys(open: boolean): void {
  useEffect(() => {
    if (!open) return;
    yieldKeys(1);
    return () => yieldKeys(-1);
  }, [open]);
}

/** Keeps the current shot by name; if it vanished, the same index clamped shows the next one. */
export function refreshDevCaptureViewerList(list: DevCaptureEntry[]): void {
  const s = useDevCaptureViewer.getState();
  if (!s.open) return;
  // The old list stays so the close can still play on the last shot.
  if (list.length === 0) return closeDevCaptureViewer();
  const current = s.list[s.index]?.name;
  const found = list.findIndex((e) => e.name === current);
  const index = found >= 0 ? found : Math.min(s.index, list.length - 1);
  useDevCaptureViewer.setState({ list, index });
}

export function useOpenDevCapture(): DevCaptureEntry | null {
  return useDevCaptureViewer((s) => (s.open ? (s.list[s.index] ?? null) : null));
}
