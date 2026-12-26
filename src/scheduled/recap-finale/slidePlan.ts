import type { RecapBundle, SlideId } from "./types";

/** Slides to show, in order. Null when there is too little to make a recap. */
export function slidePlan(data: RecapBundle): SlideId[] | null {
  const rows: [SlideId, boolean][] = [
    ["first-song", data.firstSong !== null],
    ["listening", data.listenSec >= 3600],
    ["top-artist", data.topArtist !== null],
    ["top-songs", data.topTracks.length > 0],
    ["watching", data.watchSec >= 3600 || data.topChannel !== null],
    ["games", data.gameSec >= 3600],
    ["downloads", data.downloads > 0],
    ["biggest-day", data.biggestDay !== null],
    ["calendar", data.activeDays > 0],
    ["hours", data.binge !== null || data.clock.cells.some((day) => day.some((c) => c.value > 0))],
    ["personality", data.personality !== null],
  ];
  const middle = rows.filter(([, has]) => has).map(([id]) => id);
  return middle.length < 3 ? null : ["opener", ...middle, "share"];
}
