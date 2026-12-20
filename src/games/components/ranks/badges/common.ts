/** Shared inks for the rank badges: one outline color and weight, three-tone flat materials. */
export const LINE = "#0d0b0a";
export const SW = 3;

export type Tone = { l: string; b: string; d: string };

export const GOLD: Tone = { l: "#fff0a6", b: "#e8bb3c", d: "#a5730f" };

export const f = (n: number) => +n.toFixed(2);

export const st = (w = SW) => `stroke="${LINE}" stroke-width="${w}" stroke-linejoin="round"`;

/**
 * Badges are drawn as SVG markup on a 128 box. Clip ids carry this token so each mounted
 * emblem can swap in its own id and two badges on one page never share a clipPath.
 */
export const ID = "%ID%";
