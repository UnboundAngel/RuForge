import { describe, expect, it } from "vitest";
import { loudestStart, recapSong, usableSongs } from "./soundtrackPick";

const song = (path: string, duration = 200) => ({ path, duration });
type Song = ReturnType<typeof song> | null;
const played = (first: Song, artist: Song, songs: Song[], bad: string[] = []) =>
  recapSong({ first, artist, songs }, new Set(bad))?.path ?? null;
const top = [song("1"), song("2")];

describe("recap soundtrack", () => {
  it("plays the top artist's song over the #1", () => {
    expect(played(song("f"), song("a"), top)).toBe("a");
  });

  it("falls back to the ranking, then the first song", () => {
    expect(played(song("f"), null, top)).toBe("1");
    expect(played(song("f"), song("a", 601), top, ["1"])).toBe("2");
    expect(played(song("f"), null, [])).toBe("f");
  });

  it("is silent with no songs", () => {
    expect(played(null, null, [])).toBeNull();
    expect(usableSongs([null, null], new Set())).toEqual([]);
  });

  it("skips long, missing, failed and repeated tracks", () => {
    const songs = [song("long", 601), null, song("failed"), song("ok", 600), song("ok"), song("unknown", 0)];
    expect(usableSongs(songs, new Set(["failed"])).map((s) => s.path)).toEqual(["ok", "unknown"]);
  });
});

describe("loudest stretch", () => {
  /** Half-second steps at one level, in tenths of LUFS. */
  const at = (tenths: number, seconds: number) => Array<number>(seconds * 2).fill(tenths);

  it("starts just before the loud section after a quiet intro", () => {
    expect(loudestStart([...at(-300, 60), ...at(-90, 40), ...at(-200, 60)], 0.5)).toBe(58);
  });

  it("ignores a loud last 30 seconds", () => {
    expect(loudestStart([...at(-200, 20), ...at(-120, 20), ...at(-300, 20), ...at(-50, 30)], 0.5)).toBe(18);
  });

  it("starts a short track at the beginning", () => {
    expect(loudestStart(at(-100, 40), 0.5)).toBe(0);
  });

  it("finds nothing in silence", () => {
    expect(loudestStart(at(-700, 120), 0.5)).toBeNull();
    expect(loudestStart([], 0.5)).toBeNull();
  });
});
