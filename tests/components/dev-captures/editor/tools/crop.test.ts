import { beforeEach, describe, expect, it, vi } from "vitest";
import * as S from "../../../../../src/components/dev-captures/editor/doc/editorDocStore";
import { canvasFill, EMPTY_DOC, parseDoc, serializeDoc } from "../../../../../src/components/dev-captures/editor/doc/markTypes";
import { buildGrid } from "../../../../../src/components/dev-captures/editor/hit/gridIndex";
import { applyCrop, bindCropLeave, canvasArea, cropTool, setCanvasBg } from "../../../../../src/components/dev-captures/editor/tools/crop";
import type { ToolEnv, ToolPoint } from "../../../../../src/components/dev-captures/editor/tools/index";

const env: ToolEnv = {
  u: 1,
  nat: { w: 400, h: 200 },
  px: 1,
  slop: 6,
  grid: buildGrid([], 1),
  style: { color: "red", width: "m", fill: false, hand: true },
  hide: vi.fn(),
  editText: vi.fn(),
};
const pt = (x: number, y: number, shift = false): ToolPoint => ({ x, y, p: 0.5, shift, alt: false, taps: 1, pen: false });

function drag(from: [number, number], to: [number, number], shift = false) {
  const g = cropTool.onDown(env, pt(...from));
  g?.onMove(pt(...to, shift));
  g?.onUp();
}

const crop = () => S.currentDoc().crop;
const past = () => S.useEditorDoc.getState().history.past.length;

describe("crop tool", () => {
  beforeEach(() => {
    S.loadDoc(EMPTY_DOC);
    S.setTool("crop");
  });

  it("drafts across drags and applies as one undo entry", () => {
    drag([400, 200], [300.4, 150.6]);
    expect(crop()).toEqual({ x: 0, y: 0, w: 300, h: 151 });
    drag([0, 0], [10, 20]);
    expect(crop()).toEqual({ x: 10, y: 20, w: 290, h: 131 });
    expect(past()).toBe(0);
    applyCrop();
    expect(past()).toBe(1);
    S.undoDoc();
    expect(crop()).toBeNull();
  });

  it("Esc's cancel puts the old crop back", () => {
    drag([400, 200], [200, 100]);
    applyCrop();
    drag([200, 100], [300, 150]);
    S.cancelGesture();
    expect(crop()).toEqual({ x: 0, y: 0, w: 200, h: 100 });
  });

  it("moves an existing crop inside the image and keeps aspect with Shift", () => {
    drag([400, 200], [200, 100]);
    drag([100, 50], [400, 50]);
    expect(crop()).toEqual({ x: 200, y: 0, w: 200, h: 100 });
    drag([200, 100], [300, 80], true);
    expect(crop()).toEqual({ x: 240, y: 0, w: 160, h: 80 });
  });

  it("dragging back to the whole image is no crop, and a click changes nothing", () => {
    drag([400, 200], [200, 100]);
    drag([200, 100], [400, 200]);
    expect(crop()).toBeNull();
    applyCrop();
    expect(past()).toBe(0);
    drag([50, 50], [51, 51]);
    expect(crop()).toBeNull();
  });

  it("dragging a handle past an image edge grows the canvas, capped per side", () => {
    drag([0, 0], [-20.4, -10]);
    expect(crop()).toEqual({ x: -20, y: -10, w: 420, h: 210 });
    drag([400, 200], [450, 230]);
    expect(crop()).toEqual({ x: -20, y: -10, w: 470, h: 240 });
    // 512 px past each edge at most, for a shot smaller than that.
    drag([450, 230], [9000, 9000]);
    expect(crop()).toEqual({ x: -20, y: -10, w: 932, h: 722 });
    applyCrop();
    expect(past()).toBe(1);
  });

  it("a move never grows the canvas, and a new box may start outside the image", () => {
    drag([400, 200], [200, 100]);
    drag([100, 50], [-300, -300]);
    expect(crop()).toEqual({ x: 0, y: 0, w: 200, h: 100 });
    drag([-30, -40], [430, 240]);
    expect(crop()).toEqual({ x: -30, y: -40, w: 460, h: 280 });
  });

  it("a canvas color drafts with the crop: Enter applies it alone, Esc drops it, the same color is no change", () => {
    setCanvasBg("white");
    expect(S.useEditorDoc.getState().history.base).toBeNull();
    setCanvasBg("black");
    S.cancelGesture();
    expect(S.currentDoc().bg).toBeUndefined();
    setCanvasBg("clear");
    applyCrop();
    expect(past()).toBe(1);
    expect(canvasFill(S.currentDoc())).toBe("transparent");
  });

  it("leaving the tool applies the draft", () => {
    const off = bindCropLeave();
    drag([400, 200], [200, 100]);
    S.setTool("select");
    off();
    expect(past()).toBe(1);
    expect(S.useEditorDoc.getState().history.base).toBeNull();
  });
});

describe("canvasArea", () => {
  const nat = { w: 400, h: 200 };
  it("is the image for no crop or one inside it, and grows to a crop past it", () => {
    expect(canvasArea(null, nat)).toEqual({ x: 0, y: 0, w: 400, h: 200 });
    expect(canvasArea({ x: 10, y: 20, w: 100, h: 50 }, nat)).toEqual({ x: 0, y: 0, w: 400, h: 200 });
    expect(canvasArea({ x: -30, y: 50, w: 100, h: 300 }, nat)).toEqual({ x: -30, y: 0, w: 430, h: 350 });
  });
});

describe("sidecar crop", () => {
  it("loads an old doc unchanged and keeps a grown crop and its canvas color", () => {
    const old = { v: 1, marks: [], crop: { x: 10, y: 20, w: 100, h: 50 } };
    expect(parseDoc(JSON.stringify(old))).toEqual(old);
    const grown = { v: 1 as const, marks: [], crop: { x: -40, y: -8, w: 500, h: 260 }, bg: "black" as const };
    expect(parseDoc(serializeDoc(grown))).toEqual(grown);
    expect(parseDoc(JSON.stringify({ ...grown, bg: "pink" }))).toEqual({ ...grown, bg: undefined });
    expect(canvasFill(EMPTY_DOC)).toBe("#FFFFFF");
  });
});
