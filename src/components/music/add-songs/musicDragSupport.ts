import type { DragPayload } from "./musicPointerDrag";

/** Files a drag can carry into another app; collections stay in-app. */
export function filesToHandOff(payload: DragPayload): string[] {
  if (payload.kind === "videos") return payload.files.map((f) => f.path);
  return payload.kind === "paths" ? payload.paths : [];
}

export const outsideWindow = (x: number, y: number) =>
  x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight;

export function scrollParent(el: Element | null): HTMLElement | null {
  for (let node = el; node && node !== document.body; node = node.parentElement) {
    if (!(node instanceof HTMLElement) || node.scrollHeight <= node.clientHeight) continue;
    const { overflowY } = getComputedStyle(node);
    if (overflowY === "auto" || overflowY === "scroll") return node;
  }
  return null;
}
