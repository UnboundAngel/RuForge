import { beforeEach, describe, expect, it } from "vitest";
import * as S from "../../../../../src/components/dev-captures/editor/doc/editorDocStore";
import { commit, createHistory, isDirty, markSaved, preview, redo, undo } from "../../../../../src/components/dev-captures/editor/doc/history";
import { EMPTY_DOC, parseDoc, serializeDoc, type CaptureDoc, type Mark } from "../../../../../src/components/dev-captures/editor/doc/markTypes";

const base = { seed: 7, color: "red", width: "m", hand: true } as const;
const pen = (id: string): Mark => ({ ...base, id, kind: "pen", pts: [[0, 0, 0.5], [10, 10, 0.5]], sim: true });
const rect = (id: string, x = 0): Mark => ({ ...base, id, kind: "rect", x, y: 0, w: 20, h: 10, fill: false });
const withMarks = (...marks: Mark[]): CaptureDoc => ({ ...EMPTY_DOC, marks });
const doc = () => S.currentDoc();

describe("history", () => {
  it("undoes and redoes; a new commit clears redo", () => {
    const a = withMarks(pen("a"));
    const b = withMarks(pen("a"), pen("b"));
    let h = commit(commit(createHistory(EMPTY_DOC), a), b);
    h = undo(h);
    expect(h.present).toBe(a);
    h = redo(h);
    expect(h.present).toBe(b);
    h = commit(undo(h), withMarks());
    expect(h.future).toHaveLength(0);
    expect(redo(h)).toBe(h);
  });

  it("coalesces a drag into one entry and one undo returns the start", () => {
    const start = withMarks(rect("r"));
    let h = commit(createHistory(EMPTY_DOC), start);
    for (let x = 1; x <= 30; x++) h = preview(h, withMarks(rect("r", x)));
    const end = withMarks(rect("r", 31));
    h = commit(h, end);
    expect(h.past).toHaveLength(2);
    expect(undo(h).present).toBe(start);
  });

  it("undo mid-gesture only drops the gesture", () => {
    const start = withMarks(rect("r"));
    const h = preview(commit(createHistory(EMPTY_DOC), start), withMarks(rect("r", 5)));
    expect(undo(h).present).toBe(start);
    expect(undo(h).past).toHaveLength(1);
  });

  it("caps past at 200 and tracks dirty against the saved doc", () => {
    let h = createHistory(EMPTY_DOC);
    expect(isDirty(h)).toBe(false);
    for (let i = 0; i < 250; i++) h = commit(h, withMarks(rect(`r${i}`)));
    expect(h.past).toHaveLength(200);
    expect(isDirty(h)).toBe(true);
    h = markSaved(h);
    expect(isDirty(h)).toBe(false);
    expect(isDirty(undo(h))).toBe(true);
  });
});

describe("editorDocStore", () => {
  beforeEach(() => S.loadDoc(EMPTY_DOC));

  it("snap is its own step: one undo brings the freehand stroke back", () => {
    const stroke = pen("s");
    S.addMark(stroke);
    S.replaceStroke("s", rect("s"));
    expect(doc().marks[0].kind).toBe("rect");
    S.undoDoc();
    expect(doc().marks[0]).toBe(stroke);
    S.redoDoc();
    expect(doc().marks[0].kind).toBe("rect");
  });

  it("drag previews do not bump version; the commit bumps once", () => {
    S.addMark(rect("r"));
    const v = S.useEditorDoc.getState().version;
    const from = doc();
    for (let x = 1; x < 10; x++) S.previewDoc(S.mapMarks(from, new Set(["r"]), (m) => rect(m.id, x)));
    expect(S.useEditorDoc.getState().version).toBe(v);
    S.commitDoc(S.mapMarks(from, new Set(["r"]), (m) => rect(m.id, 10)));
    expect(S.useEditorDoc.getState().version).toBe(v + 1);
    S.undoDoc();
    expect(doc()).toBe(from);
  });

  it("prunes vanished ids from the selection and restyles the selection as one entry", () => {
    S.addMark(rect("r"));
    S.addMark(pen("p"));
    S.selectMarks(["r", "p"]);
    S.setStyle({ color: "blue", fill: true });
    expect(doc().marks.map((m) => m.color)).toEqual(["blue", "blue"]);
    expect(doc().marks[0]).toMatchObject({ fill: true });
    expect(S.useEditorDoc.getState().style.color).toBe("blue");
    S.removeMarks(new Set(["p"]));
    expect([...S.useEditorDoc.getState().selection]).toEqual(["r"]);
    S.undoDoc();
    S.undoDoc();
    expect(doc().marks.map((m) => m.color)).toEqual(["red", "red"]);
    expect(S.getMark("p")?.kind).toBe("pen");
  });
});

describe("sidecar", () => {
  it("round-trips and drops bad or duplicate marks", () => {
    const d: CaptureDoc = { v: 1, marks: [pen("a"), rect("b")], crop: { x: 1, y: 2, w: 3, h: 4 } };
    expect(parseDoc(serializeDoc(d))).toEqual(d);
    const raw = JSON.stringify({ v: 1, crop: { x: 0, y: 0, w: 0, h: 1 }, marks: [rect("a"), rect("a"), { ...rect("c"), color: "pink" }, { kind: "nope" }] });
    expect(parseDoc(raw)).toEqual({ v: 1, crop: null, marks: [rect("a")] });
    expect(parseDoc("{")).toBeNull();
    expect(parseDoc(JSON.stringify({ v: 2, marks: [] }))).toBeNull();
  });
});
