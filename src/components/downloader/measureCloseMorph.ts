import type { DownloaderCloseMorphPayload } from "./DownloaderCloseMorph";

export function measureDownloaderCloseMorph(
  thumbnailOverride?: string | null,
): DownloaderCloseMorphPayload | null {
  const rail = document.querySelector<HTMLElement>('[data-rail-tab="downloader"]');
  if (!rail) return null;
  const to = rail.getBoundingClientRect();
  if (to.width <= 0 || to.height <= 0) return null;

  const thumbEl = document.querySelector<HTMLElement>("[data-downloader-hero-thumb]");
  const from = (thumbEl ?? document.querySelector<HTMLElement>("[data-downloader-panel]"))?.getBoundingClientRect();
  if (!from || from.width <= 0 || from.height <= 0) return null;

  const img = thumbEl?.querySelector("img");
  const thumbnail = thumbnailOverride || img?.currentSrc || img?.src || null;

  return { thumbnail, from, to };
}
