import { useCallback, useEffect, useMemo, useRef } from "react";
import { WORD_BOX } from "./welcomeInkPaths";

/** "word", or the index of a track segment. */
export type InkStroke = "word" | 0 | 1 | 2;

type Strokes = { word: SVGPathElement | null; track: (SVGPathElement | null)[] };

// A hand slows into the start and end of a stroke; ease-in-out over the whole stroke is close enough.
const inOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

const toStage = (p: DOMPoint, word: boolean): [number, number] =>
  word ? [WORD_BOX.x + p.x * WORD_BOX.scale, WORD_BOX.y + p.y * WORD_BOX.scale] : [p.x, p.y];

/**
 * Drives the welcome's strokes straight on the SVG (no React renders per frame): hides them, writes
 * them at pen speed, and holds a stroke at a fraction for the download. Every run is cancelled by the next.
 */
export function useInkPen(reduceMotion: boolean) {
  const strokes = useRef<Strokes>({ word: null, track: [null, null, null] });
  const pen = useRef<SVGGElement | null>(null);
  const run = useRef(0);
  const follow = useRef({ stroke: 1 as InkStroke, shown: 0, target: 0, raf: 0 });

  const pathOf = useCallback((s: InkStroke) => (s === "word" ? strokes.current.word : strokes.current.track[s]), []);

  /** Shows `f` of a stroke and puts the nib at its tip. */
  const draw = useCallback(
    (s: InkStroke, f: number) => {
      const path = pathOf(s);
      if (!path) return;
      const length = path.getTotalLength();
      path.style.strokeDasharray = `${length} ${length + 1}`;
      path.style.strokeDashoffset = String(length * (1 - f));
      const [x, y] = toStage(path.getPointAtLength(length * f), s === "word");
      pen.current?.setAttribute("transform", `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    },
    [pathOf],
  );

  const reset = useCallback(() => {
    run.current++;
    cancelAnimationFrame(follow.current.raf);
    // The word goes last so the nib ends up resting where the writing starts.
    ([2, 1, 0, "word"] as const).forEach((s) => draw(s, 0));
  }, [draw]);

  /** Writes a whole stroke; resolves false if another run took over. */
  const write = useCallback(
    (s: InkStroke, ms: number) => {
      const id = run.current;
      if (reduceMotion) {
        draw(s, 1);
        return Promise.resolve(true);
      }
      return new Promise<boolean>((done) => {
        const t0 = performance.now();
        const step = (now: number) => {
          if (id !== run.current) return done(false);
          const t = Math.min(1, (now - t0) / ms);
          draw(s, inOut(t));
          if (t < 1) requestAnimationFrame(step);
          else done(true);
        };
        requestAnimationFrame(step);
      });
    },
    [draw, reduceMotion],
  );

  /** Eases a stroke toward `target`, so download progress never makes the pen jump. */
  const hold = useCallback(
    (s: InkStroke, target: number) => {
      const f = follow.current;
      if (f.stroke !== s) Object.assign(f, { stroke: s, shown: 0 });
      f.target = target;
      cancelAnimationFrame(f.raf);
      const step = () => {
        f.shown = reduceMotion ? f.target : f.shown + (f.target - f.shown) * 0.14;
        if (Math.abs(f.target - f.shown) < 0.001) f.shown = f.target;
        draw(s, f.shown);
        if (f.shown !== f.target) f.raf = requestAnimationFrame(step);
      };
      f.raf = requestAnimationFrame(step);
    },
    [draw, reduceMotion],
  );

  /** Cancels any run in flight and leaves the strokes as drawn; a pending `write` resolves false. */
  const stop = useCallback(() => {
    run.current++;
    cancelAnimationFrame(follow.current.raf);
  }, []);

  useEffect(() => stop, [stop]);

  // One object for the welcome's life, so effects that take the pen do not rerun every render.
  return useMemo(() => ({ strokes, pen, reset, write, hold, set: draw, stop }), [reset, write, hold, draw, stop]);
}

export type InkPen = ReturnType<typeof useInkPen>;
