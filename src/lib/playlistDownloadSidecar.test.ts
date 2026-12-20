import { describe, expect, it } from "vitest";
import {
  isStalePlaylistCoverUrl,
  isUsablePlaylistCoverUrl,
  mergePlaylistSidecarMetadata,
  playlistSidecarLocationFromTrackPath,
} from "@/lib/playlistDownloadSidecar";
import { playlistLocalCoverPath } from "@/albumCoverPath";

describe("isStalePlaylistCoverUrl", () => {
  it("treats bare maxresdefault as stale", () => {
    expect(
      isStalePlaylistCoverUrl(
        "https://i9.ytimg.com/s_p/OLAK5uy_test/maxresdefault.jpg",
      ),
    ).toBe(true);
  });

  it("accepts signed s_p art", () => {
    expect(
      isStalePlaylistCoverUrl(
        "https://i9.ytimg.com/s_p/OLAK5uy_test/sddefault.jpg?sqp=x&rs=y",
      ),
    ).toBe(false);
  });

  it("treats bare unsigned s_p paths as stale", () => {
    expect(
      isStalePlaylistCoverUrl(
        "https://i9.ytimg.com/s_p/OLAK5uy_test/sddefault.jpg",
      ),
    ).toBe(true);
  });
});

describe("mergePlaylistSidecarMetadata cover", () => {
  it("prefers signed patch over stale base", () => {
    const merged = mergePlaylistSidecarMetadata(
      {
        coverUrl: "https://i9.ytimg.com/s_p/OLAK5uy_test/maxresdefault.jpg",
      },
      {
        coverUrl: "https://i9.ytimg.com/s_p/OLAK5uy_test/sddefault.jpg?sqp=x",
      },
    );
    expect(merged.coverUrl).toContain("sddefault");
    expect(merged.coverUrl).toContain("?");
  });

  it("keeps signed base when patch is stale", () => {
    const signed = "https://i9.ytimg.com/s_p/OLAK5uy_test/sddefault.jpg?sqp=x";
    const merged = mergePlaylistSidecarMetadata(
      { coverUrl: signed },
      { coverUrl: "https://i9.ytimg.com/s_p/OLAK5uy_test/maxresdefault.jpg" },
    );
    expect(merged.coverUrl).toBe(signed);
  });

  it("returns null cover when both sides are stale", () => {
    const merged = mergePlaylistSidecarMetadata(
      {
        coverUrl: "https://i9.ytimg.com/s_p/OLAK5uy_test/maxresdefault.jpg",
      },
      {
        coverUrl: "https://i9.ytimg.com/s_p/OLAK5uy_test/mqdefault.jpg",
      },
    );
    expect(merged.coverUrl).toBeNull();
  });
});

describe("playlistSidecarLocationFromTrackPath", () => {
  it("parses Playlists folder segment", () => {
    expect(
      playlistSidecarLocationFromTrackPath(
        "C:/RuForge/Media/Playlists/Meteora/01 - Numb/track.mp3",
      ),
    ).toEqual({ outputDir: "C:/RuForge/Media", folderName: "Meteora", bucket: "Playlists" });
  });

  it("keeps the folder's own spelling so a Linux cover path still hits", () => {
    const loc = playlistSidecarLocationFromTrackPath("/home/u/x/playlists/Road/01.mp3");
    expect(loc).toEqual({ outputDir: "/home/u/x", folderName: "Road", bucket: "playlists" });
    expect(playlistLocalCoverPath(loc!)).toBe("/home/u/x/playlists/Road/.ruforge-playlist-cover.jpg");
  });

  it("keeps a backslash in a Linux folder name", () => {
    const loc = playlistSidecarLocationFromTrackPath(String.raw`/home/u/My\Dl/Playlists/AC\DC/01.mp3`);
    expect(loc).toEqual({ outputDir: String.raw`/home/u/My\Dl`, folderName: String.raw`AC\DC`, bucket: "Playlists" });
    expect(playlistLocalCoverPath(loc!)).toBe(String.raw`/home/u/My\Dl/Playlists/AC\DC/.ruforge-playlist-cover.jpg`);
  });

  it("joins a Windows cover path with the separator the folder uses", () => {
    const loc = { outputDir: "C:\\Downloads\\", folderName: "Road", bucket: "Playlists" };
    expect(playlistLocalCoverPath(loc)).toBe("C:\\Downloads\\Playlists\\Road\\.ruforge-playlist-cover.jpg");
  });
});

describe("isUsablePlaylistCoverUrl", () => {
  it("rejects null and stale", () => {
    expect(isUsablePlaylistCoverUrl(null)).toBe(false);
    expect(
      isUsablePlaylistCoverUrl(
        "https://i9.ytimg.com/s_p/OLAK5uy_test/maxresdefault.jpg",
      ),
    ).toBe(false);
  });
});
