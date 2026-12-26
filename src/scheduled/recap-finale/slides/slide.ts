import type { ReactNode } from "react";
import type { Cast } from "../prints/castCovers";
import type { Spot, View } from "../stage/geometry";
import type { RecapBundle } from "../types";

export type Ground = "red" | "paper" | "ink";

type Slide = {
  ground: Ground;
  /** Darkens the top edge, where covers run under the progress bars. */
  shade?: boolean;
  spots: Map<number, Spot>;
  body: ReactNode;
};

type SlideContext = {
  data: RecapBundle;
  cast: Cast;
  view: View;
  /** No usable cover in the library: posters are type and flat squares. */
  bare: boolean;
  /** "since October", when this slide's data starts later than January. */
  since: string | null;
};

export type SlideMaker = (ctx: SlideContext) => Slide;

const month = (style: "long" | "short", index: number) =>
  new Date(2024, index, 1).toLocaleDateString("en-US", { month: style });

export const monthName = (index: number) => month("long", index);
export const monthShort = (index: number) => month("short", index);

export const count = (n: number) => Math.round(n).toLocaleString("en-US");
export const plural = (n: number, one: string) => `${count(n)} ${one}${Math.round(n) === 1 ? "" : "s"}`;
export const hoursOf = (sec: number) => Math.round(sec / 3600);

/** Local calendar parts of a "YYYY-MM-DD" date. */
export function dateParts(date: string): { month: number; day: number } {
  return { month: Number(date.slice(5, 7)) - 1, day: Number(date.slice(8, 10)) };
}

/** Untitled plays are stored under their file path. */
export function trackTitle(label: string): string {
  return /[\\/]/.test(label) ? label.replace(/^.*[\\/]/, "").replace(/\.\w{2,5}$/, "") : label;
}

export function sizeLabel(bytes: number): string {
  const units = ["MB", "GB", "TB"];
  let n = bytes / 1024 ** 2;
  let u = 0;
  while (n >= 1000 && u < 2) {
    n /= 1024;
    u++;
  }
  return `${n < 10 ? Math.round(n * 10) / 10 : Math.round(n)} ${units[u]}`;
}
