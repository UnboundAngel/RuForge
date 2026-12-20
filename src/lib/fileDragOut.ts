import { invoke } from "@tauri-apps/api/core";

import type { MusicDragGhost } from "@/components/music/musicDragImage";

/** A fast flick releases the button soon after the edge; past this the drop matters more than the card. */
const CARD_WAIT_MS = 150;

/** Settles once the card window shows this drag's card; the wait for it is capped at `CARD_WAIT_MS`. */
let cardReady: Promise<unknown> | null = null;
let warmed = false;
let dragOutActive = false;

/**
 * True while a file drag that left RuForge is in flight. The OS drag fires no dragstart here, so a
 * drag carried back onto the window would otherwise look like files dropped from File Explorer.
 */
export function isFileDragOutActive(): boolean {
  return dragOutActive;
}

/**
 * Hands library files to a native OS drag, so another app gets the real files. Rust re-checks
 * every path against the library roots and refuses anything outside them. Settles once the drag
 * is over.
 */
export async function startLibraryFileDrag(paths: string[]): Promise<void> {
  dragOutActive = true;
  try {
    // The OS drag blocks the app until the drop, so give the card page a moment to paint first.
    const ready = cardReady;
    cardReady = null;
    if (ready) await Promise.race([ready.catch(() => {}), new Promise((r) => window.setTimeout(r, CARD_WAIT_MS))]);
    await invoke("start_library_file_drag", { paths });
  } finally {
    dragOutActive = false;
  }
}

/** Loads the card page on the first press, so the first drag out already has its card. */
export function warmDragCard(): void {
  if (warmed) return;
  warmed = true;
  invoke("warm_drag_card").catch((err) => {
    warmed = false;
    console.warn("[drag-out] card window failed", err);
  });
}

/** Hands the card window this drag's card, before the drag reaches the edge. */
export function prepareDragCard({ title, subtitle, cover, stack = [] }: MusicDragGhost): Promise<void> {
  const ready = invoke<void>("prepare_drag_card", { card: { title, subtitle, cover, stack } });
  cardReady = ready;
  return ready;
}
