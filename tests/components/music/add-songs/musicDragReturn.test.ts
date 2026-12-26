import { describe, expect, it, vi } from "vitest";

import { followMusicDragReturn } from "../../../../src/components/music/add-songs/musicDragReturn";

function fire(target: EventTarget, type: string, init: { relatedTarget?: unknown } = {}) {
  const transfer = { types: ["Files"], dropEffect: "copy" };
  const ev = new Event(type, { cancelable: true });
  Object.defineProperty(ev, "dataTransfer", { value: transfer });
  Object.defineProperty(ev, "relatedTarget", { value: init.relatedTarget ?? null });
  target.dispatchEvent(ev);
  return { prevented: ev.defaultPrevented, dropEffect: transfer.dropEffect };
}

function setup(takes: boolean) {
  const page = new EventTarget();
  const h = { over: vi.fn(() => takes), leave: vi.fn(), drop: vi.fn() };
  const stop = followMusicDragReturn(h, page);
  return { page, h, stop };
}

describe("followMusicDragReturn", () => {
  it("accepts the drag back only where a zone takes it", () => {
    expect(fire(setup(true).page, "dragover")).toEqual({ prevented: true, dropEffect: "copy" });
    expect(fire(setup(false).page, "dragenter")).toEqual({ prevented: true, dropEffect: "none" });
  });

  it("parks only when the drag leaves the page, not when it crosses between elements", () => {
    const { page, h } = setup(true);
    fire(page, "dragleave", { relatedTarget: {} });
    expect(h.leave).not.toHaveBeenCalled();
    fire(page, "dragleave");
    expect(h.leave).toHaveBeenCalledOnce();
  });

  it("drops through the in-app drag and never lets the page load the file", () => {
    const { page, h } = setup(true);
    expect(fire(page, "drop").prevented).toBe(true);
    expect(h.drop).toHaveBeenCalledOnce();
  });

  // Node's EventTarget keeps capture listeners after a matching remove, so this checks the calls.
  it("takes off every listener it put on once the native drag is over", () => {
    const page = new EventTarget();
    const add = vi.spyOn(page, "addEventListener");
    const remove = vi.spyOn(page, "removeEventListener");
    followMusicDragReturn({ over: () => true, leave: () => {}, drop: () => {} }, page)();
    expect(add.mock.calls).toHaveLength(4);
    expect(remove.mock.calls).toEqual(add.mock.calls);
  });
});
