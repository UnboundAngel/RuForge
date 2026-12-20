import { useEffect, type RefObject } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";

const HOVER_EVENT = "rf-snap-hover";
const HOVER_CLASS = "is-hovered";

/** Auto-hide turns the box off while the title band is folded away; everything else only re-syncs. */
let wanted = true;
let button: HTMLElement | null = null;
let frame: number | null = null;

function detachNow(): Promise<void> {
  return invoke<void>("snap_bounds_detach").catch(() => undefined);
}

function syncNow(): void {
  frame = null;
  const rect = button?.getBoundingClientRect();
  if (!wanted || !rect || rect.width === 0 || rect.height === 0) {
    void detachNow();
    return;
  }
  const dpr = window.devicePixelRatio || 1;
  const left = Math.round(rect.left * dpr);
  const top = Math.round(rect.top * dpr);
  void invoke("snap_bounds_update", {
    x: left,
    y: top,
    width: Math.round(rect.right * dpr) - left,
    height: Math.round(rect.bottom * dpr) - top,
  }).catch(() => undefined);
}

/** Coalesces bursts into one frame, but always measures when it runs: a stale rect is the bug this module exists to fix. */
function scheduleSync(): void {
  if (frame !== null) return;
  frame = requestAnimationFrame(syncNow);
}

export function attachSnapLayout(): void {
  wanted = true;
  scheduleSync();
}

export function detachSnapLayout(): Promise<void> {
  wanted = false;
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  button?.classList.remove(HOVER_CLASS);
  return detachNow();
}

/**
 * Windows only clears the hover on WM_NCMOUSELEAVE, which never comes when another app takes focus with the
 * cursor on maximize. A pointer move inside the webview proves the cursor left the box, so rebuild it.
 */
function onPagePointerMove(): void {
  if (!button?.classList.contains(HOVER_CLASS)) return;
  button.classList.remove(HOVER_CLASS);
  void detachNow().then(() => {
    if (wanted) scheduleSync();
  });
}

/** Keeps the native snap layout hit box on top of `ref`'s button through resizes, maximize and DPI changes. */
export function useSnapLayoutButton(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = ref.current;
    if (!el || !isTauri()) return;
    button = el;
    scheduleSync();

    const observer = new ResizeObserver(scheduleSync);
    observer.observe(el);
    observer.observe(document.documentElement);
    const onVisible = () => {
      if (document.visibilityState === "visible") scheduleSync();
    };
    window.addEventListener("resize", scheduleSync);
    window.addEventListener("pointermove", onPagePointerMove, { passive: true });
    document.addEventListener("visibilitychange", onVisible);

    const appWindow = getCurrentWindow();
    const unlisteners = [
      appWindow.onResized(scheduleSync),
      appWindow.onScaleChanged(scheduleSync),
      listen<boolean>(HOVER_EVENT, (e) => el.classList.toggle(HOVER_CLASS, e.payload)),
    ];

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", scheduleSync);
      window.removeEventListener("pointermove", onPagePointerMove);
      document.removeEventListener("visibilitychange", onVisible);
      for (const p of unlisteners) void p.then((off) => off());
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
      if (button === el) button = null;
      el.classList.remove(HOVER_CLASS);
      void detachNow();
    };
  }, [ref]);
}
