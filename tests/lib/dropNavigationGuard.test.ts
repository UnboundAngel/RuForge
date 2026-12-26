import { describe, expect, it } from "vitest";

import { installDropNavigationGuard } from "../../src/lib/dropNavigationGuard";

type FakeTransfer = { types: string[]; dropEffect: string };

class FakeTarget extends EventTarget {
  constructor(private readonly editable = false) {
    super();
  }
  closest(): unknown {
    return this.editable ? this : null;
  }
}

function fire(target: EventTarget, type: string, types: string[], claim = false) {
  const transfer: FakeTransfer = { types, dropEffect: "copy" };
  const ev = new Event(type, { cancelable: true });
  Object.defineProperty(ev, "dataTransfer", { value: transfer });
  // A zone registered before the guard that already took the drag.
  if (claim) ev.preventDefault();
  target.dispatchEvent(ev);
  return { prevented: ev.defaultPrevented, dropEffect: transfer.dropEffect };
}

describe("installDropNavigationGuard", () => {
  it("refuses a file or link nothing claimed, so the page is never loaded in its place", () => {
    const page = new FakeTarget();
    installDropNavigationGuard(page);
    for (const types of [["Files"], ["text/uri-list"], ["text/plain"]]) {
      expect(fire(page, "dragover", types)).toEqual({ prevented: true, dropEffect: "none" });
      expect(fire(page, "drop", types).prevented).toBe(true);
    }
  });

  it("leaves a zone's own accept alone", () => {
    const page = new FakeTarget();
    installDropNavigationGuard(page);
    expect(fire(page, "dragover", ["Files"], true)).toEqual({ prevented: true, dropEffect: "copy" });
  });

  it("lets text land in a text field but never a file", () => {
    const field = new FakeTarget(true);
    installDropNavigationGuard(field);
    expect(fire(field, "dragover", ["text/plain"]).prevented).toBe(false);
    expect(fire(field, "drop", ["text/uri-list"]).prevented).toBe(false);
    expect(fire(field, "dragover", ["Files"]).dropEffect).toBe("none");
    expect(fire(field, "drop", ["Files"]).prevented).toBe(true);
  });
});
