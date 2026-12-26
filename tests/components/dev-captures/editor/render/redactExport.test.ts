import { describe, expect, it } from "vitest";
import { mulberry32 } from "@/lib/mulberry32";
import * as S from "../../../../../src/components/dev-captures/editor/doc/editorDocStore";
import { EMPTY_DOC, parseDoc, REDACT_MODES, serializeDoc, type Mark, type RedactMode } from "../../../../../src/components/dev-captures/editor/doc/markTypes";
import { exportFrame, paintBase, paintDoc, type Ctx2D, type ExportCtx } from "../../../../../src/components/dev-captures/editor/render/drawMark";

const W = 200;
const H = 120;
const base = { seed: 7, color: "red", width: "m", hand: true } as const;
/** Runs past the right edge, so the burn is clipped as well as rounded. */
const redact = (mode: RedactMode): Mark => ({ ...base, id: `r-${mode}`, kind: "redact", x: 20.4, y: 30.6, w: 300, h: 60, mode });
const step = (id: string, x: number): Mark => ({ ...base, id, kind: "step", x, y: 10 });

/** White page with dark glyph-like bars; the seed picks the "text". */
function textImage(seed: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(W * H * 4).fill(255);
  const rand = mulberry32(seed);
  for (let g = 0; g < 400; g++) {
    const gx = Math.floor(rand() * (W - 6));
    const gy = Math.floor(rand() * (H - 10));
    const tall = rand() > 0.5;
    for (let j = 0; j < (tall ? 9 : 2); j++) {
      for (let i = 0; i < (tall ? 2 : 6); i++) px.fill(20, ((gy + j) * W + gx + i) * 4, ((gy + j) * W + gx + i) * 4 + 3);
    }
  }
  return px;
}

/**
 * Stands in for a `cw` x `ch` export canvas: putImageData copies rows (no compositing) and refuses to write
 * outside the canvas, step labels are recorded with where the transform puts them.
 */
function fakeCtx(src: Uint8ClampedArray, cw = W, ch = H) {
  const px = src.slice();
  const labels: string[] = [];
  const at: [number, number][] = [];
  const t = { x: 0, y: 0 };
  const ctx = {
    canvas: { width: cw, height: ch },
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData(img: ImageData, x: number, y: number) {
      expect(x >= 0 && y >= 0 && x + img.width <= cw && y + img.height <= ch).toBe(true);
      for (let j = 0; j < img.height; j++) px.set(img.data.subarray(j * img.width * 4, (j + 1) * img.width * 4), ((y + j) * cw + x) * 4);
    },
    translate(dx: number, dy: number) {
      t.x += dx;
      t.y += dy;
    },
    beginPath() {},
    arc() {},
    fill() {},
    fillText(s: string, x: number, y: number) {
      labels.push(s);
      at.push([x + t.x, y + t.y]);
    },
  };
  return { ctx: ctx as unknown as ExportCtx, px, labels, at, t };
}

/** Rounded and clipped to the canvas, as the burn is: x 20..200, y 31..91. */
function region(px: Uint8ClampedArray): number[] {
  const out: number[] = [];
  for (let y = 31; y < 91; y++) out.push(...px.subarray((y * W + 20) * 4, (y * W + W) * 4));
  return out;
}

describe("redact export", () => {
  const a = textImage(1);
  const b = textImage(2);

  it.each(REDACT_MODES)("%s: the burned region is identical over different text and opaque", (mode) => {
    expect(region(a)).not.toEqual(region(b));
    const pa = fakeCtx(a);
    const pb = fakeCtx(b);
    paintDoc(pa.ctx, [redact(mode)], 1);
    paintDoc(pb.ctx, [redact(mode)], 1);
    const ra = region(pa.px);
    expect(ra).toEqual(region(pb.px));
    expect(ra.filter((_, i) => i % 4 === 3).every((v) => v === 255)).toBe(true);
    // Rows above the box keep the source.
    expect(pa.px.subarray(0, 30 * W * 4)).toEqual(a.subarray(0, 30 * W * 4));
  });

  it("modes differ and the seed drives the pattern", () => {
    const burn = (m: Mark) => {
      const f = fakeCtx(a);
      paintDoc(f.ctx, [m], 1);
      return region(f.px);
    };
    const noise = burn(redact("noise"));
    expect(noise).not.toEqual(burn(redact("solid")));
    expect(noise).not.toEqual(burn(redact("frosted")));
    expect(noise).not.toEqual(burn({ ...redact("noise"), seed: 8 }));
  });
});

describe("cropped export", () => {
  const crop = { x: 50.4, y: 19.6, w: 100, h: 80 };

  it("frames the crop in whole px, grown past the image where it reaches, capped, or the whole image", () => {
    expect(exportFrame(crop, W, H)).toEqual({ x: 50, y: 20, w: 100, h: 80 });
    expect(exportFrame({ x: -10, y: 100, w: 400, h: 60 }, W, H)).toEqual({ x: -10, y: 100, w: 400, h: 60 });
    expect(exportFrame({ x: -1000, y: 0, w: 3000, h: 10 }, W, H)).toEqual({ x: -512, y: 0, w: 1224, h: 10 });
    expect(exportFrame(null, W, H)).toEqual({ x: 0, y: 0, w: W, h: H });
  });

  it("a grown canvas is filled around the image only, the image at its offset", () => {
    const f = exportFrame({ x: -10, y: -20, w: 230, h: 160 }, W, H);
    const calls: unknown[][] = [];
    const rec = (name: string) => (...a: unknown[]) => calls.push([name, ...a]);
    const ctx = { fillStyle: "", fillRect: rec("fill"), clearRect: rec("clear"), drawImage: (_img: unknown, x: number, y: number) => calls.push(["draw", x, y]) };
    paintBase(ctx as unknown as Ctx2D, {} as CanvasImageSource, { w: W, h: H }, f, "#FFFFFF");
    expect(ctx.fillStyle).toBe("#FFFFFF");
    expect(calls).toEqual([["fill", 0, 0, 230, 160], ["clear", 10, 20, W, H], ["draw", 10, 20]]);
  });

  it.each(REDACT_MODES)("%s: the burn inside the crop matches the uncropped burn, and only the canvas is written", (mode) => {
    const f = exportFrame(crop, W, H);
    const full = fakeCtx(textImage(1));
    paintDoc(full.ctx, [redact(mode)], 1);
    const cut = fakeCtx(new Uint8ClampedArray(f.w * f.h * 4), f.w, f.h);
    paintDoc(cut.ctx, [redact(mode)], 1, f);
    // The box covers image rows 31..91, crop rows 11..71; rows around it stay untouched.
    expect(cut.px.subarray(0, 11 * f.w * 4).every((v) => v === 0)).toBe(true);
    expect(cut.px.subarray(71 * f.w * 4).every((v) => v === 0)).toBe(true);
    for (let y = 11; y < 71; y++) {
      const row = cut.px.subarray(y * f.w * 4, (y + 1) * f.w * 4);
      const want = full.px.subarray(((y + f.y) * W + f.x) * 4, ((y + f.y) * W + f.x + f.w) * 4);
      expect(row).toEqual(want);
    }
    expect(cut.t).toEqual({ x: 0, y: 0 });
  });

  it("draws marks shifted by the crop corner", () => {
    const f = exportFrame(crop, W, H);
    const cut = fakeCtx(new Uint8ClampedArray(f.w * f.h * 4), f.w, f.h);
    paintDoc(cut.ctx, [step("s", 70)], 1, f);
    expect(cut.at).toEqual([[20, -10]]);
  });

  it("skips a redaction outside the crop", () => {
    const f = exportFrame({ x: 0, y: 0, w: 15, h: 20 }, W, H);
    const cut = fakeCtx(new Uint8ClampedArray(f.w * f.h * 4), f.w, f.h);
    paintDoc(cut.ctx, [redact("solid")], 1, f);
    expect(cut.px.every((v) => v === 0)).toBe(true);
  });
});

describe("steps", () => {
  it("renumber 1..n in creation order after a delete", () => {
    S.loadDoc(EMPTY_DOC);
    for (const id of ["a", "b", "c", "d"]) S.addMark(step(id, id.charCodeAt(0)));
    const labels = () => {
      const f = fakeCtx(new Uint8ClampedArray(W * H * 4));
      paintDoc(f.ctx, S.currentDoc().marks, 1);
      return f.labels;
    };
    expect(labels()).toEqual(["1", "2", "3", "4"]);
    S.removeMarks(new Set(["b"]));
    expect(labels()).toEqual(["1", "2", "3"]);
    expect(S.currentDoc().marks.map((m) => m.id)).toEqual(["a", "c", "d"]);
  });
});

describe("sidecar", () => {
  it("round-trips step and redact marks and drops a bad redact mode", () => {
    const marks = [step("s", 5), redact("frosted")];
    expect(parseDoc(serializeDoc({ ...EMPTY_DOC, marks }))?.marks).toEqual(marks);
    const bad = JSON.stringify({ ...EMPTY_DOC, marks: [{ ...redact("solid"), mode: "blur" }, { ...step("s", 1), x: "1" }] });
    expect(parseDoc(bad)?.marks).toEqual([]);
  });
});
