import { describe, expect, it } from "vitest";
import type { MediaFile } from "@/types";
import type { VirtualPlaylistRecord } from "@/virtualPlaylists";
import { sidebarArtists, sidebarPlaylists } from "../../../src/components/music/musicLibrarySidebar";

function track(name: string, extra: Partial<MediaFile> = {}): MediaFile {
  return {
    name,
    path: `C:\\m\\${name}.mp3`,
    size: 1,
    created: 1,
    duration: 100,
    thumbnailPath: null,
    ruforgePosterPath: null,
    subtitlePath: null,
    chapters: null,
    downloadMetadataHint: null,
    sourceUrl: null,
    sourceId: null,
    ...extra,
  };
}

function playlist(id: string, title: string, updatedAt: number, extra: Partial<VirtualPlaylistRecord> = {}): VirtualPlaylistRecord {
  return {
    id,
    title,
    kind: "music",
    updatedAt,
    items: [{ path: `C:\\m\\${title}.mp3`, addedAt: 1 }],
    ...extra,
  };
}

const gym = playlist("1", "gym", 20);
const chill = playlist("2", "Chill", 30);
const adrenaline = playlist("3", "adrenaline", 10);
const records = [gym, chill, adrenaline];
const library = [track("gym"), track("Chill"), track("adrenaline")];
const titles = (rows: { title: string }[]) => rows.map((r) => r.title);

describe("sidebarPlaylists", () => {
  it("sorts by recents or alphabetical; custom puts unplaced playlists newest first, then by position", () => {
    expect(titles(sidebarPlaylists(records, library, "recents", ""))).toEqual(["Chill", "gym", "adrenaline"]);
    expect(titles(sidebarPlaylists(records, library, "alphabetical", ""))).toEqual(["adrenaline", "Chill", "gym"]);
    expect(titles(sidebarPlaylists(records, library, "custom", ""))).toEqual(["Chill", "gym", "adrenaline"]);
    const placed = [{ ...gym, libraryOrder: 1 }, chill, { ...adrenaline, libraryOrder: 0 }];
    expect(titles(sidebarPlaylists(placed, library, "custom", ""))).toEqual(["Chill", "adrenaline", "gym"]);
  });

  it("filters by title, case-insensitively", () => {
    expect(titles(sidebarPlaylists(records, library, "custom", "  CH "))).toEqual(["Chill"]);
    expect(sidebarPlaylists(records, library, "custom", "zzz")).toEqual([]);
  });

  it("resolves tracks and the cover once per row", () => {
    const withCover = playlist("4", "Cover", 1, { thumbnailPath: "C:\\m\\Cover.mp3" });
    const [row] = sidebarPlaylists([withCover], [track("Cover")], "custom", "");
    expect(row!.tracks.map((t) => t.name)).toEqual(["Cover"]);
    expect(row!.coverFile?.name).toBe("Cover");
    expect(sidebarPlaylists([chill], library, "custom", "")[0]!.coverFile).toBeNull();
  });

  it("leaves downloaded albums out", () => {
    const album = playlist("5", "Album - Alone Again", 1, { sourceFolder: "album - alone again_" });
    const lib = [track("Album - Alone Again"), track("Chill")];
    expect(titles(sidebarPlaylists([album, chill], lib, "custom", ""))).toEqual(["Chill"]);
  });

  it("trusts the sidecar stamp, else falls back to album tags matching the folder", () => {
    const stamped = playlist("8", "Meteora", 1, { sourceFolder: "meteora", album: true });
    const notAlbum = playlist("9", "Album - Mix", 1, { sourceFolder: "album - mix", album: false });
    const tagged = playlist("10", "Hybrid Theory", 1, {
      sourceFolder: "hybrid theory",
      items: ["a", "b"].map((n) => ({ path: `C:\\m\\${n}.mp3`, addedAt: 1 })),
    });
    const lib = [
      track("Meteora"),
      track("Album - Mix"),
      track("a", { album: "Hybrid Theory (Bonus Edition)" }),
      track("b", { album: "Hybrid Theory" }),
    ];
    expect(titles(sidebarPlaylists([stamped, notAlbum, tagged], lib, "custom", ""))).toEqual(["Album - Mix"]);
  });

  it("hides downloaded folders with no playable tracks but keeps empty user playlists", () => {
    const folder = playlist("6", "Gone", 1, { sourceFolder: "gone" });
    const empty = playlist("7", "Fresh", 1, { items: [] });
    const other = track("Unrelated");
    expect(titles(sidebarPlaylists([folder, empty], [other], "custom", ""))).toEqual(["Fresh"]);
  });

  it("keeps downloaded folders while the library is still empty", () => {
    const folder = playlist("6", "Gone", 1, { sourceFolder: "gone" });
    expect(titles(sidebarPlaylists([folder], [], "custom", ""))).toEqual(["Gone"]);
  });
});

describe("sidebarArtists", () => {
  const tracks = [
    track("one", { artist: "Zed feat. Amy", created: 5, thumbnailPath: "zed.jpg" }),
    track("two", { artist: "zed", created: 50 }),
    track("three", { artist: "Amy", created: 20 }),
    track("untagged"),
  ];

  it("groups by primary artist and skips tracks without one", () => {
    const zed = sidebarArtists(tracks, "custom", "").find((a) => a.key === "zed");
    expect(zed).toMatchObject({ name: "Zed", trackCount: 2, latest: 50, cover: "zed.jpg" });
    expect(sidebarArtists(tracks, "custom", "")).toHaveLength(2);
  });

  it("sorts by name, newest track, or track count", () => {
    const names = (sort: "recents" | "alphabetical" | "custom") => sidebarArtists(tracks, sort, "").map((a) => a.name);
    expect(names("alphabetical")).toEqual(["Amy", "Zed"]);
    expect(names("recents")).toEqual(["Zed", "Amy"]);
    expect(names("custom")).toEqual(["Zed", "Amy"]);
  });

  it("filters by artist name", () => {
    expect(sidebarArtists(tracks, "custom", "am").map((a) => a.name)).toEqual(["Amy"]);
  });
});
