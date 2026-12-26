import { beforeEach, describe, expect, it } from "vitest";
import { markBounds } from "../../../../../src/components/dev-captures/editor/hit/gridIndex";
import { copyMarks, duplicateMarks, nudgeMarks, pasteMarks } from "../../../../../src/components/dev-captures/editor/doc/clipboard";
import * as S from "../../../../../src/components/dev-captures/editor/doc/editorDocStore";
import { EMPTY_DOC, type Mark } from "../../../../../src/components/dev-captures/editor/doc/markTypes";

const base = { seed: 7, color: "red", width: "m", hand: false } as const;
const rect = (id: string, x = 100, y = 100): Mark => ({ ...base, id, kind: "rect", x, y, w: 20, h: 10, fill: false });
const SIZE = { w: 1000, h: 800 };
const state = () => S.useEditorDoc.getState();
const marks = () => S.currentDoc().marks;
const past = () => state().history.past.length;
const xy = (m: Mark | undefined) => (m?.kind === "rect" ? [m.x, m.y] : null);

beforeEach(() => {
  S.loadDoc({ ...EMPTY_DOC, marks: [rect("a"), rect("b", 300, 300)] });
  S.setTool("pen");
});

// Runs first: the clipboard is module state that later tests fill.
describe("paste with an empty clipboard", () => {
  it("does nothing and adds no undo entry", () => {
    const v = state().version;
    expect(copyMarks()).toBe(false);
    pasteMarks(SIZE);
    expect(state().version).toBe(v);
    expect(past()).toBe(0);
    expect(marks()).toHaveLength(2);
  });
});

describe("copy and paste", () => {
  it("pastes copies with new ids, 16 px further each time, one entry each, selected under Select", () => {
    S.selectMarks(["a"]);
    expect(copyMarks()).toBe(true);
    pasteMarks(SIZE);
    pasteMarks(SIZE);
    const [, , p1, p2] = marks();
    expect(marks()).toHaveLength(4);
    expect(new Set(marks().map((m) => m.id)).size).toBe(4);
    expect(xy(p1)).toEqual([116, 116]);
    expect(xy(p2)).toEqual([132, 132]);
    expect(past()).toBe(2);
    expect([...state().selection]).toEqual([p2!.id]);
    expect(state().tool).toBe("select");
    S.undoDoc();
    expect(marks()).toHaveLength(3);
  });

  it("pulls the offset back so a paste stays on the image", () => {
    S.loadDoc({ ...EMPTY_DOC, marks: [rect("e", 975, 100)] });
    S.selectMarks(["e"]);
    copyMarks();
    pasteMarks(SIZE);
    const b = markBounds(marks()[1]!, 1);
    expect(b.x + b.w).toBeCloseTo(SIZE.w);
    expect(xy(marks()[1])![1]).toBe(116);
  });
});

describe("duplicate and select all", () => {
  it("duplicates the selection 16 px down-right as one entry and selects the copies", () => {
    S.selectMarks(["a", "b"]);
    duplicateMarks(SIZE);
    expect(marks().slice(2).map(xy)).toEqual([[116, 116], [316, 316]]);
    expect(past()).toBe(1);
    expect(state().selection).toEqual(new Set(marks().slice(2).map((m) => m.id)));
  });

  it("does nothing with no selection", () => {
    duplicateMarks(SIZE);
    expect(past()).toBe(0);
    expect(marks()).toHaveLength(2);
  });

  it("selects every mark", () => {
    S.selectAllMarks();
    expect(state().selection).toEqual(new Set(["a", "b"]));
    expect(state().tool).toBe("select");
  });
});

describe("nudge", () => {
  it("folds a held burst into one entry and leaves unselected marks alone", () => {
    S.selectMarks(["a"]);
    const b = marks()[1];
    expect(nudgeMarks(1, 0, false)).toBe(true);
    for (let i = 0; i < 5; i++) nudgeMarks(1, 0, true);
    expect(xy(marks()[0])).toEqual([106, 100]);
    expect(marks()[1]).toBe(b);
    expect(past()).toBe(1);
    nudgeMarks(0, 10, false);
    expect(past()).toBe(2);
    S.undoDoc();
    S.undoDoc();
    expect(xy(marks()[0])).toEqual([100, 100]);
  });

  it("starts a new entry when a repeat follows an undo", () => {
    S.selectMarks(["a"]);
    nudgeMarks(1, 0, false);
    nudgeMarks(1, 0, false);
    S.undoDoc();
    nudgeMarks(1, 0, true);
    expect(past()).toBe(2);
    expect(xy(marks()[0])).toEqual([102, 100]);
  });

  it("reports no selection so the arrow can page instead", () => {
    expect(nudgeMarks(1, 0, false)).toBe(false);
    expect(past()).toBe(0);
  });
});
