import { describe, expect, it } from "vitest";
import { AUDIO_SURFACES } from "../../../src/playback/audioSurfaces";

const MEDIA_ELEMENT = /new\s+(?:window\.)?Audio\s*\(|createElement\(\s*["'`](?:audio|video)["'`]|<audio\b|<video\b/;

const sources = import.meta.glob<string>("/src/**/*.{ts,tsx}", {
  query: "?raw",
  import: "default",
  eager: true,
});

function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

function makesMediaElement(path: string): boolean {
  return MEDIA_ELEMENT.test(stripComments(sources[path] ?? ""));
}

describe("audio surfaces", () => {
  const listed = new Set(AUDIO_SURFACES.map((s) => `/${s.file}`));

  it("lists every file that creates a media element", () => {
    const missing = Object.keys(sources)
      .filter((f) => !/\.test\.(ts|tsx)$/.test(f) && f !== "/src/playback/audioSurfaces.ts")
      .filter(makesMediaElement)
      .filter((f) => !listed.has(f));
    expect(
      missing,
      "New media element: add it to src/playback/audioSurfaces.ts and docs/agents/audio-surfaces.md with its volume, leveling and equalizer path",
    ).toEqual([]);
  });

  it("has no stale entries", () => {
    expect(AUDIO_SURFACES.map((s) => `/${s.file}`).filter((f) => !makesMediaElement(f))).toEqual([]);
  });

  it("explains every path and exemption", () => {
    for (const s of AUDIO_SURFACES) {
      expect(s.volume.length, s.file).toBeGreaterThan(0);
      expect(s.leveling.length, s.file).toBeGreaterThan(0);
      expect(s.eq.length, s.file).toBeGreaterThan(0);
      if (s.exempt !== undefined) expect(s.exempt.length, s.file).toBeGreaterThan(0);
    }
  });
});
