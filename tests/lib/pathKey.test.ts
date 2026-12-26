import { describe, expect, it } from "vitest";
import {
  dirKey,
  isPathInside,
  pathBaseName,
  pathDirName,
  pathJoin,
  pathKey,
  pathSegments,
  pathSeparator,
  toSlashes,
} from "../../src/lib/pathKey";

describe("pathKey", () => {
  it("keeps case on posix paths and folds it on Windows paths", () => {
    expect(pathKey("/home/u/Music")).not.toBe(pathKey("/home/u/music"));
    expect(pathKey("C:\\X\\a.mp3")).toBe(pathKey("c:/x/A.MP3"));
  });
});

describe("dirKey", () => {
  it("drops trailing separators on posix and keeps case", () => {
    expect(dirKey("/home/u/Music/")).toBe("/home/u/Music");
    expect(dirKey("/home/u/Music//")).toBe(dirKey("/home/u/Music"));
    expect(dirKey("/home/u/Music")).not.toBe(dirKey("/home/u/music"));
  });

  it("keeps roots as roots", () => {
    expect(dirKey("/")).toBe("/");
    expect(dirKey("C:\\")).toBe("c:\\");
    expect(dirKey("c:/")).toBe("c:\\");
    expect(dirKey("")).toBe("");
  });

  it("treats Windows spellings of one folder as the same", () => {
    expect(dirKey("C:\\X")).toBe(dirKey("c:/x/"));
  });
});

describe("isPathInside", () => {
  it("needs a real separator boundary", () => {
    expect(isPathInside("/a/MediaArchive/x.mp4", "/a/Media")).toBe(false);
    expect(isPathInside("/a/Media/x.mp4", "/a/Media")).toBe(true);
    expect(isPathInside("/a/Media/x.mp4", "/a/Media/")).toBe(true);
    expect(isPathInside("/a/Media", "/a/Media/")).toBe(true);
    expect(isPathInside("C:\\a\\MediaArchive\\x.mp4", "c:/a/media")).toBe(false);
    expect(isPathInside("C:\\A\\Media\\x.mp4", "c:/a/media/")).toBe(true);
  });

  it("is case-sensitive on posix", () => {
    expect(isPathInside("/home/u/music/a.mp3", "/home/u/Music")).toBe(false);
  });

  it("handles roots and refuses an empty folder", () => {
    expect(isPathInside("/a/b.mp4", "/")).toBe(true);
    expect(isPathInside("C:\\a\\b.mp4", "C:\\")).toBe(true);
    expect(isPathInside("/a/b.mp4", "")).toBe(false);
  });
});

describe("pathBaseName", () => {
  it("splits Windows and relative paths on either separator", () => {
    expect(pathBaseName("/home/u/a.mp3")).toBe("a.mp3");
    expect(pathBaseName("C:\\x/y\\b.mp4")).toBe("b.mp4");
    expect(pathBaseName("\\\\nas\\share\\c.mp3")).toBe("c.mp3");
    expect(pathBaseName("..\\Music\\d.mp3")).toBe("d.mp3");
    expect(pathBaseName("plain")).toBe("plain");
  });

  it("keeps a backslash in a Linux file name", () => {
    expect(pathBaseName(String.raw`/home/u/AC\DC - TNT.mp3`)).toBe(String.raw`AC\DC - TNT.mp3`);
  });
});

describe("pathDirName and pathSegments", () => {
  it("split where pathBaseName does", () => {
    expect(pathDirName("C:\\x/y\\b.mp4")).toBe("C:\\x/y");
    expect(pathDirName(String.raw`/m/AC\DC/a.mp3`)).toBe(String.raw`/m/AC\DC`);
    expect(pathDirName("/a.mp3")).toBe("");
    expect(pathDirName("plain")).toBe("");
    expect(pathSegments("C:\\x/y\\b.mp4")).toEqual(["C:", "x", "y", "b.mp4"]);
    expect(pathSegments(String.raw`/m/AC\DC/a.mp3`)).toEqual(["", "m", String.raw`AC\DC`, "a.mp3"]);
  });
});

describe("pathSeparator, toSlashes and pathJoin", () => {
  it("write the separator the path already uses", () => {
    expect(pathSeparator("C:\\x")).toBe("\\");
    expect(pathSeparator("C:/x")).toBe("/");
    expect(pathSeparator(String.raw`/m/AC\DC`)).toBe("/");
    expect(toSlashes("C:\\x\\y")).toBe("C:/x/y");
    expect(toSlashes(String.raw`/m/AC\DC`)).toBe(String.raw`/m/AC\DC`);
  });

  it("join onto a folder without doubling its trailing separator", () => {
    expect(pathJoin("C:\\Downloads\\", "Playlists", "a")).toBe("C:\\Downloads\\Playlists\\a");
    expect(pathJoin("/home/u/", "a")).toBe("/home/u/a");
    expect(pathJoin(String.raw`/home/u/dir\\`, "a")).toBe(String.raw`/home/u/dir\\/a`);
    expect(pathJoin("", "a.json")).toBe("/a.json");
  });
});
