import { describe, expect, it } from "vitest";
import { sidecarIsAlbum } from "../../src/lib/downloadedAlbums";

describe("sidecarIsAlbum", () => {
  it("reads the kind, else the release list id", () => {
    expect(sidecarIsAlbum({ listUrl: "https://music.youtube.com/playlist?list=PLabc", playlistKind: "album" })).toBe(true);
    expect(sidecarIsAlbum({ listUrl: "https://www.youtube.com/playlist?list=OLAK5uy_xyz", playlistKind: null })).toBe(true);
    expect(sidecarIsAlbum({ listUrl: "https://www.youtube.com/playlist?list=PLabc", playlistKind: "userPlaylist" })).toBe(false);
  });
});
