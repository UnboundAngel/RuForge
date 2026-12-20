import { clamp } from "./clamp";

export const DEFAULT_ACCENT = "#EDCF9B";

/** One-click accents, shared by the Settings picker and the first-run color quest. */
export const ACCENT_PRESETS = ["#EDCF9B", "#F0A070", "#E07A5F", "#A8C686", "#7EB8C9", "#8FA8D8", "#C4A1E0", "#E8D5C4"] as const;

export type Rgb = { r: number; g: number; b: number };
export type Hsv = { h: number; s: number; v: number };

/** Normalizes `#rrggbb` or `rrggbb` to uppercase `#RRGGBB`; anything else is null. */
export function parseHex(raw: string): string | null {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(raw.trim());
  return m ? `#${m[1].toUpperCase()}` : null;
}

export function hexToRgb(hex: string): Rgb | null {
  const parsed = parseHex(hex);
  if (!parsed) return null;
  const n = parseInt(parsed.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const to = (c: number) => clamp(Math.round(c), 0, 255).toString(16).padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`.toUpperCase();
}

function hsvToRgb({ h, s, v }: Hsv): Rgb {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return (v - v * s * clamp(Math.min(k, 4 - k), 0, 1)) * 255;
  };
  return { r: f(5), g: f(3), b: f(1) };
}

export const hsvToHex = (hsv: Hsv) => rgbToHex(hsvToRgb(hsv));

export function hexToHsv(hex: string): Hsv {
  const { r, g, b } = hexToRgb(hex) ?? hexToRgb(DEFAULT_ACCENT)!;
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const d = max - Math.min(rn, gn, bn);
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

/** Fully saturated, full brightness color of a hue, for the picker's hue field and thumb. */
export const hueHex = (h: number) => hsvToHex({ h, s: 1, v: 1 });
