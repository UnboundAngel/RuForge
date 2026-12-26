import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PlayPauseMorphIcon } from "../../../src/components/ui/PlayPauseMorphIcon";

const draw = (playing: boolean) => renderToStaticMarkup(<PlayPauseMorphIcon playing={playing} />);

// WebKitGTK ignores a CSS `d` declaration, so the glyph path must carry the `d` attribute itself.
describe("PlayPauseMorphIcon", () => {
  it.each([true, false])("draws both blades through the d attribute when playing=%s", (playing) => {
    const html = draw(playing);
    const paths = html.match(/<path [^>]*>/g) ?? [];
    expect(paths).toHaveLength(1);
    expect(/ d="([^"]*)"/.exec(paths.join())?.[1]?.match(/M\d[^MZ]*Z/g)).toHaveLength(2);
    expect(paths.join()).not.toMatch(/style="[^"]*\bd:/);
  });

  it("shows a different picture for each state", () => {
    expect(draw(true)).not.toBe(draw(false));
  });
});
