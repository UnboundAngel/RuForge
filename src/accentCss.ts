/** Keeps `index.css` `--accent` / `--accent-glow` in sync with RuForge appearance settings. */
import { DEFAULT_ACCENT, hexToRgb, type Rgb } from "./lib/accentColorMath";

/** Legacy brown is opt-in and video mode only; `index.html` sets the same attribute before first paint. */
export function syncRuforgeVideoPalette(legacy: boolean) {
  const root = document.documentElement;
  if (legacy) root.dataset.rfVideoPalette = "legacy";
  else delete root.dataset.rfVideoPalette;
}

export function syncRuforgeDensity(compact: boolean) {
  const root = document.documentElement;
  if (compact) root.dataset.rfDensity = "compact";
  else delete root.dataset.rfDensity;
}

export function syncRuforgeAccentCss(hex: string, returnRgb?: boolean): Rgb | void {
  const safe = hex?.trim() || DEFAULT_ACCENT;
  const root = document.documentElement;
  root.style.setProperty("--accent", safe);
  const rgb = hexToRgb(safe) ?? hexToRgb(DEFAULT_ACCENT)!;
  root.style.setProperty("--accent-rgb", `${rgb.r}, ${rgb.g}, ${rgb.b}`);
  // Space-separated twin for CSS written as `rgb(var(...) / a)`, like the website changelog the System Center reuses.
  root.style.setProperty("--accent-rgb-space", `${rgb.r} ${rgb.g} ${rgb.b}`);
  root.style.setProperty("--accent-glow", `rgba(${rgb.r},${rgb.g},${rgb.b},0.28)`);
  if (returnRgb) return rgb;
}
