import { useEffect, useRef, type RefObject } from "react";
import { chordFromEvent, type HotkeyChord } from "@/lib/hotkeys";
import { useDevCaptureViewer } from "@/lib/devCaptureViewerStore";

const FOCUSABLE = "button:not([disabled]),[href],input,[tabindex]:not([tabindex='-1'])";

function trapTab(e: KeyboardEvent, root: HTMLElement | null): void {
  const items = root ? [...root.querySelectorAll<HTMLElement>(FOCUSABLE)] : [];
  if (items.length === 0) {
    e.preventDefault();
    return;
  }
  const first = items[0]!;
  const last = items[items.length - 1]!;
  const inside = root!.contains(document.activeElement);
  if (e.shiftKey && (!inside || document.activeElement === first)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (!inside || document.activeElement === last)) {
    e.preventDefault();
    first.focus();
  }
}

/**
 * The viewer's single key owner. Window capture runs before every app hotkey, Settings' Esc and
 * menu Esc handlers, so nothing under the viewer sees a key while it is open. Every key except Tab
 * is swallowed: the spec's "keys matchHotkeyEvent would match" is a subset, and asking it bumps
 * the usage counters. View and edit mode share it; `handle` returns true when it ran the chord.
 * The text-mark editor keeps every key, so typing works and it commits on its own Esc.
 */
export function useViewerKeys(
  active: boolean,
  rootRef: RefObject<HTMLElement | null>,
  handle: (chord: HotkeyChord, repeat: boolean) => boolean,
) {
  const handleRef = useRef(handle);
  handleRef.current = handle;

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (useDevCaptureViewer.getState().keyYield > 0) return;
      const typing = e.target instanceof HTMLElement && e.target.closest("[data-rf-text-editor]");
      // Ctrl+S while typing commits the text first (blur) so the save includes it.
      if (typing && !(e.ctrlKey && e.key.toLowerCase() === "s")) return;
      if (typing) (e.target as HTMLElement).blur();
      if (e.key === "Tab") {
        trapTab(e, rootRef.current);
        return;
      }
      e.stopImmediatePropagation();
      const chord = chordFromEvent(e);
      const done = chord ? handleRef.current(chord, e.repeat) : false;
      if (e.key === "Alt" || done) e.preventDefault();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [active, rootRef]);
}
