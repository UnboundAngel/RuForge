const EDITABLE = "input, textarea, [contenteditable=''], [contenteditable='true'], [contenteditable='plaintext-only']";

/** Text or a link dragged into a text field is still the field's own drop to take. */
function textIntoField(e: DragEvent): boolean {
  const target = e.target as Element | null;
  if (typeof target?.closest !== "function" || !target.closest(EDITABLE)) return false;
  return !e.dataTransfer?.types.includes("Files");
}

/**
 * WebView2 and WebKitGTK both load a dropped file or link as the page when nothing on it takes the
 * drop, which swapped the whole window for a media player. A dragover nobody claimed is claimed
 * here with `none`, so the cursor still says no and the browser never falls back to loading;
 * bubble phase on the window, so every drop zone has had its say first. The drop guard is capture
 * phase: a drop that does fire must never load, even past a zone that stops propagation.
 */
export function installDropNavigationGuard(target: EventTarget = window): void {
  target.addEventListener("dragover", (ev) => {
    const e = ev as DragEvent;
    if (e.defaultPrevented || textIntoField(e)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "none";
  });
  target.addEventListener(
    "drop",
    (ev) => {
      if (!textIntoField(ev as DragEvent)) ev.preventDefault();
    },
    true,
  );
}
