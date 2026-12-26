import { describe, expect, it } from "vitest";
import { matchMovedSongs } from "../../../src/components/music/musicRelink";

describe("matchMovedSongs", () => {
  it("matches by file name, ignoring case and folders", () => {
    const moves = matchMovedSongs(["C:\\old\\Song.mp3", "C:\\old\\gone.flac"], ["D:\\new\\sub\\song.MP3"]);
    expect([...moves]).toEqual([["C:\\old\\Song.mp3", "D:\\new\\sub\\song.MP3"]]);
  });

  it("matches Linux file names exactly, since case makes two files there", () => {
    expect(matchMovedSongs(["/old/Song.mp3"], ["/new/song.mp3"]).size).toBe(0);
    const moves = matchMovedSongs(["/old/Song.mp3", "/old/song.mp3"], ["/new/Song.mp3", "/new/song.mp3"]);
    expect([...moves]).toEqual([
      ["/old/Song.mp3", "/new/Song.mp3"],
      ["/old/song.mp3", "/new/song.mp3"],
    ]);
  });

  it("skips names that are not unique on either side", () => {
    expect(matchMovedSongs(["C:\\a\\x.mp3"], ["D:\\1\\x.mp3", "D:\\2\\x.mp3"]).size).toBe(0);
    expect(matchMovedSongs(["C:\\a\\x.mp3", "C:\\b\\x.mp3"], ["D:\\1\\x.mp3"]).size).toBe(0);
  });
});
