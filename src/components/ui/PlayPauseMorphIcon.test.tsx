import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlayPauseMorphIcon } from "./PlayPauseMorphIcon";

// WebKitGTK ignores a CSS `d` declaration, so each glyph path must carry the `d` attribute itself.
describe("PlayPauseMorphIcon", () => {
  it.each([true, false])("draws both paths through the d attribute when playing=%s", (playing) => {
    const html = renderToStaticMarkup(<PlayPauseMorphIcon playing={playing} />);
    const paths = html.match(/<path [^>]*>/g) ?? [];
    expect(paths).toHaveLength(2);
    for (const path of paths) {
      expect(path).toMatch(/ d="M\d/);
      expect(path).not.toMatch(/style="[^"]*\bd:/);
    }
  });
});
