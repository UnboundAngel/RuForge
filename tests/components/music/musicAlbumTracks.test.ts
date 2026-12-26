import { describe, expect, it } from "vitest";
import type { MediaFile } from "@/types";
import { albumSongTitle, albumTrackNo, dedupeAlbumTracks, sortAlbumTracks } from "../../../src/components/music/musicAlbumTracks";

function track(path: string, name: string, extra: Partial<MediaFile> = {}): MediaFile {
  return {
    path,
    name,
    size: 0,
    created: 0,
    duration: 0,
    thumbnailPath: null,
    ruforgePosterPath: null,
    subtitlePath: null,
    chapters: null,
    downloadMetadataHint: null,
    sourceUrl: null,
    sourceId: null,
    artist: "Sleep Token",
    ...extra,
  };
}

const a = "C:/Media/Album - Eden";
const b = "C:/Media/Eden";

describe("musicAlbumTracks", () => {
  it("lists a song once when the album sits in two folders", () => {
    const out = dedupeAlbumTracks([
      track(`${a}/06 - Ascensionism/06 - Ascensionism.m4a`, "Ascensionism"),
      track(`${b}/06 - Ascensionism/06 - Ascensionism.m4a`, "Ascensionism"),
      track(`${b}/12 - Euclid/12 - Euclid.m4a`, "Euclid"),
    ]);
    expect(out.map((t) => t.name)).toEqual(["Ascensionism", "Euclid"]);
  });

  it("collapses an Artist - Song upload onto the clean copy, whichever comes first", () => {
    const prefixed = track(`${b}/03 - Sleep Token - Granite/x.m4a`, "Sleep Token - Granite");
    const clean = track(`${a}/03 - Granite/x.m4a`, "Granite");
    expect(dedupeAlbumTracks([prefixed, clean])).toEqual([clean]);
    expect(dedupeAlbumTracks([clean, prefixed])).toEqual([clean]);
    expect(albumSongTitle(prefixed)).toBe("Granite");
    expect(albumSongTitle(clean)).toBe("Granite");
  });

  it("keeps songs whose dash is part of the title", () => {
    const out = dedupeAlbumTracks([
      track(`${a}/1.m4a`, "Intro - Reprise"),
      track(`${a}/2.m4a`, "Reprise"),
    ]);
    expect(out).toHaveLength(2);
  });

  it("orders by tag, then the file or folder number", () => {
    expect(albumTrackNo(track(`${a}/x.m4a`, "x", { trackNo: 4 }))).toBe(4);
    expect(albumTrackNo(track(`${a}/09 - Rain/Rain.m4a`, "Rain"))).toBe(9);
    expect(albumTrackNo(track(`${a}/Rain/02 - Rain.m4a`, "Rain"))).toBe(2);
    expect(albumTrackNo(track(`${a}/Rain.m4a`, "Rain"))).toBeNull();
    const sorted = sortAlbumTracks([
      track(`${a}/10 - Rain/x.m4a`, "Rain"),
      track(`${a}/02 - Vore/x.m4a`, "Vore"),
    ]);
    expect(sorted.map((t) => t.name)).toEqual(["Vore", "Rain"]);
  });
});
