import { describe, expect, it, vi } from "vitest";
import { musicSpringTracker, type MusicDropZone } from "../../../../src/components/music/add-songs/musicPointerDrag";

const zone = (spring?: MusicDropZone["spring"]): MusicDropZone => ({
  accepts: () => true,
  drop: () => {},
  spring,
});

describe("musicSpringTracker", () => {
  it("puts the view back when the drag ends without a drop", () => {
    const back = vi.fn();
    const t = musicSpringTracker();
    t.fire(zone(() => back));
    t.settle(null);
    expect(back).toHaveBeenCalledTimes(1);
  });

  it("keeps the opened page when the drop lands on the sprung row", () => {
    const back = vi.fn();
    const row = zone(() => back);
    const t = musicSpringTracker();
    t.fire(row);
    t.settle(row);
    expect(back).not.toHaveBeenCalled();
  });

  it("goes back to where the drag started, not the page in between", () => {
    const first = vi.fn();
    const second = vi.fn();
    const t = musicSpringTracker();
    t.fire(zone(() => first));
    t.fire(zone(() => second));
    t.settle(zone());
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
  });

  it("undoes once when Escape settles before the release", () => {
    const back = vi.fn();
    const t = musicSpringTracker();
    t.fire(zone(() => back));
    t.settle(null);
    t.settle(null);
    expect(back).toHaveBeenCalledTimes(1);
  });

  it("does nothing when the row was already open", () => {
    const t = musicSpringTracker();
    t.fire(zone(() => undefined));
    expect(() => t.settle(null)).not.toThrow();
  });
});
