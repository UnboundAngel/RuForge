/**
 * Routing an element through MediaElementSource makes a cross-origin source without CORS play
 * silence, so only sources known to be readable are ever styled.
 */

import { localPathFromMediaUrl } from "@/lib/mediaSrc";

/** Pure core, so the rule is testable without a DOM. */
export function isStyleSafeSource(src: string, crossOrigin: string | null, pageOrigin: string): boolean {
  if (!src) return false;
  let url: URL;
  try {
    url = new URL(src, pageOrigin);
  } catch {
    return false;
  }
  if (url.protocol === "blob:" || url.protocol === "data:") return true;
  if (url.origin === pageOrigin) return true;
  // Local files come from asset.localhost (the loopback server on Linux), which serve CORS headers; the element must ask for them.
  return localPathFromMediaUrl(url) !== null && crossOrigin !== null;
}

export function elementSource(el: HTMLMediaElement): string {
  return el.currentSrc || el.src;
}

export function isStyleSafeElement(el: HTMLMediaElement): boolean {
  if (el.srcObject) return false;
  return isStyleSafeSource(elementSource(el), el.crossOrigin, window.location.origin);
}
