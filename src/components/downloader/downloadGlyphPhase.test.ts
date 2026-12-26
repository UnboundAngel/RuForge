import { describe, expect, it } from "vitest";
import { glyphPaths, introFrame, loadingFrame, outroFrame } from "./downloadGlyphMotion";
import { glyphMoving, initialGlyph, stepGlyph, type GlyphInput, type GlyphState } from "./downloadGlyphPhase";

const idle: GlyphInput = { work: false, done: false, pct: 0, ids: "", starts: false, hidden: false, reduce: false };
const starting: GlyphInput = { ...idle, work: true, ids: "a", starts: true };
const finished: GlyphInput = { ...idle, work: true, done: true };

function run(s: GlyphState, input: GlyphInput, seconds: number): GlyphState {
  for (let i = 0; i < Math.round(seconds * 60); i++) s = stepGlyph(s, input, 1 / 60);
  return s;
}

const loading = (pct: number) => initialGlyph({ ...starting, starts: false, pct });

describe("download glyph phases", () => {
  it("plays the intro once, then holds still", () => {
    const s = run(initialGlyph(idle), starting, 2);
    expect(s.phase).toBe("loading");
    expect(glyphMoving(s, starting)).toBe(false);
  });

  it("goes straight to loading when mounted during a download", () => {
    expect(loading(0.4)).toMatchObject({ phase: "loading", shown: 0.4 });
  });

  it("glides, and only runs backwards when a job is added", () => {
    let s = stepGlyph(loading(0.5), { ...starting, pct: 0.8 }, 1 / 60);
    expect(s.shown).toBeGreaterThan(0.5);
    expect(s.shown).toBeLessThan(0.8);
    s = run(s, { ...starting, pct: 0.3 }, 1);
    expect(s.shown).toBe(0.8);
    expect(run(s, { ...starting, ids: "a b", pct: 0.4 }, 1).shown).toBe(0.4);
  });

  it("fills the ring before the outro", () => {
    let s = run(loading(0.5), finished, 0.05);
    s = stepGlyph(s, idle, 1 / 60);
    expect(s.phase).toBe("loading");
    while (s.phase === "loading") s = stepGlyph(s, idle, 1 / 60);
    expect(s).toMatchObject({ phase: "outro", shown: 1, won: true });
    expect(run(s, idle, 1.5).phase).toBe("rest");
  });

  it("drains, then ends quietly after a cancel or failure", () => {
    const s = run(loading(0.5), idle, 0.5);
    expect(s).toMatchObject({ phase: "outro", won: false, shown: 0 });
  });

  it("runs the intro backwards when cancelled during it", () => {
    let s = run(initialGlyph(idle), starting, 0.5);
    s = stepGlyph(s, idle, 1 / 60);
    expect(s.phase).toBe("undo");
    expect(run(s, idle, 0.5).phase).toBe("rest");
  });

  it("finishes the intro for a download that is already over", () => {
    let s = run(initialGlyph(idle), starting, 0.3);
    s = run(s, finished, 0.1);
    expect(s.phase).toBe("intro");
    s = run(s, finished, 3);
    expect(s).toMatchObject({ phase: "loading", shown: 1 });
    expect(stepGlyph(s, idle, 1 / 60).phase).toBe("outro");
  });

  it("swoops again for a download that starts during the outro", () => {
    let s = run(run(loading(1), finished, 0.1), idle, 0.5);
    expect(s.phase).toBe("outro");
    s = run(s, { ...starting, ids: "b" }, 1);
    expect(s.phase).toBe("intro");
  });

  it("plays nothing under the overlay", () => {
    const hidden = { ...starting, hidden: true };
    const s = run(initialGlyph(idle), hidden, 1);
    expect(s.phase).toBe("rest");
    expect(glyphMoving(s, hidden)).toBe(false);
  });

  it("cuts between icon and ring under reduced motion", () => {
    const s = stepGlyph(initialGlyph(idle), { ...starting, pct: 0.2, reduce: true }, 0);
    expect(s).toMatchObject({ phase: "loading", shown: 0.2 });
    expect(stepGlyph(s, { ...idle, reduce: true }, 0).phase).toBe("rest");
  });

  it("draws finite paths through every phase", () => {
    for (let t = 0; t <= 1.45; t += 0.05) {
      for (const q of [introFrame(t), outroFrame(t, 1), outroFrame(t, 0), loadingFrame(t / 1.45)]) {
        expect(Object.values(glyphPaths(q)).join("")).not.toMatch(/NaN|Infinity/);
      }
    }
  });
});
