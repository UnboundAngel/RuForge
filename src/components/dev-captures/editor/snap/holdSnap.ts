import { exitTransition, motionDuration, overlayFadeTransition, overlayPanelTransition } from "@/lib/overlayMotion";
import { getMark } from "../doc/editorDocStore";
import type { InkPoint, Mark, P } from "../doc/markTypes";
import { wakeLive, withAlpha } from "../liveLayer";
import { recognize } from "../recognize/recognize";
import { pack, pathLength } from "../recognize/resample";
import type { Shape } from "../recognize/types";
import { progress } from "../render/ease";
import type { DrawLive, ToolEnv, ToolPoint } from "../tools/index";
import { morph } from "./morph";
import { finishReleaseMorph, playReleaseMorph } from "./releaseMorph";
import { scribbleFill } from "./scribbleFill";
import { dragGrip, gripOf, shapeToMark, type Grip, type InkMark, type SnapMark } from "./shapeMark";

// Spec 2 G: the pointer holds within HOLD_PX screen px for GHOST_MS to show the ghost, SNAP_MS to snap.
const HOLD_PX = 4;
const GHOST_MS = 250;
const SNAP_MS = 450;
const GHOST_ALPHA = 0.6;
const MERGE_WINDOW_MS = 1500;
/** chord / length a previous stroke needs to count as the shaft of a two-stroke arrow; a curved shaft runs to about 0.7. */
const SHAFT_CHORD = 0.6;
/**
 * Release snaps an arrow with no hold, so it skips what handwriting makes: anything shorter than this on screen
 * or with a loose shaft. Lines, rects and ellipses stay hold-only, so quick circling stays freehand.
 */
const RELEASE_MIN_PX = 60;
const RELEASE_MIN_CONF = 0.5;

const snapsOnRelease = (s: Shape | null, px: number) =>
  s?.kind === "arrow" && s.confidence >= RELEASE_MIN_CONF && Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y) >= RELEASE_MIN_PX * px;

type PenMark = Extract<Mark, { kind: "pen" }>;
/** `drop` is the shaft a two-stroke arrow replaces along with the head stroke. */
type Snap ={ mark: SnapMark; drop?: string };
type Ghost = { mark: SnapMark; shaft?: PenMark; on: boolean; at: number; from: number };
type Snapped = { mark: SnapMark; base: SnapMark; drop?: string; at: number; grip: Grip; grab: P; blend: (t: number) => InkPoint[] };

/** The last pen stroke that landed freehand, the only one a head stroke may merge with. */
let lastStroke: { id: string; at: number } | null = null;

function shaftFor(now: number): PenMark | undefined {
  const m = lastStroke && now - lastStroke.at <= MERGE_WINDOW_MS ? getMark(lastStroke.id) : undefined;
  if (m?.kind !== "pen" || m.pts.length < 2) return undefined;
  const [a, b] = [m.pts[0], m.pts[m.pts.length - 1]];
  return Math.hypot(b[0] - a[0], b[1] - a[1]) / pathLength(pack(m.pts)) >= SHAFT_CHORD ? m : undefined;
}

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Hold-to-snap for one ink stroke. Recognition runs once per hold, never per move; timers only wake a live
 * frame, and the frame does the work, so a timer outliving a cancelled gesture changes nothing.
 */
export function holdSnap(env: ToolEnv, ink: InkMark) {
  finishReleaseMorph();
  const reduce = reducedMotion();
  const fadeIn = motionDuration(reduce, overlayFadeTransition);
  const fadeOut = exitTransition(reduce, overlayFadeTransition);
  const morphIn = motionDuration(reduce, overlayPanelTransition);
  let anchor = { x: ink.pts[0][0], y: ink.pts[0][1], at: performance.now() };
  let tried = false;
  let ghost: Ghost | null = null;
  let snapped: Snapped | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const alphaOf = (g: Ghost, now: number) =>
    g.on ? g.from + (GHOST_ALPHA - g.from) * progress(fadeIn, now - g.at) : g.from * (1 - progress(fadeOut, now - g.at));

  function recognizeHold(now: number, release = false): Ghost | null {
    const shaft = ink.kind === "pen" ? shaftFor(now) : undefined;
    const s = recognize(ink.pts, 1 / env.px, shaft?.pts);
    if (release && !snapsOnRelease(s, env.px)) return null;
    const mark = s && shapeToMark(s, ink);
    if (!mark) return null;
    return { mark, shaft: s.kind === "arrow" && s.mergesPrev ? shaft : undefined, on: true, at: now, from: 0 };
  }

  function snap(g: Ghost, now: number) {
    if (g.shaft) env.hide(new Set([g.shaft.id]));
    const [x, y] = ink.pts[ink.pts.length - 1];
    const src = g.shaft ? [...g.shaft.pts, ...ink.pts] : ink.pts;
    const grip = gripOf(g.mark, { x: ink.pts[0][0], y: ink.pts[0][1] });
    snapped = { mark: g.mark, base: g.mark, drop: g.shaft?.id, at: now, grip, grab: { x, y }, blend: morph(src, g.mark, env.u) };
    ghost = null;
    return snapped;
  }

  /** A quick arrow snaps on release with no hold; a scribble inside an empty shape fills it. */
  function onRelease(): Snap | null {
    if (ink.kind !== "pen") return null;
    const now = performance.now();
    const g = recognizeHold(now, true);
    if (!g) return scribbleFill(env.grid, ink);
    const s = snap(g, now);
    playReleaseMorph(env, ink, s.mark, s.blend, morphIn);
    return { mark: s.mark, drop: s.drop };
  }

  /** Wakes a frame at the next hold deadline, or now while something animates. */
  function arm(now: number, animating: boolean) {
    if (animating) return wakeLive();
    const due = !tried ? GHOST_MS : ghost?.on ? SNAP_MS : null;
    if (due === null || timer !== undefined) return;
    timer = setTimeout(() => {
      timer = undefined;
      wakeLive();
    }, Math.max(0, anchor.at + due - now));
  }

  return {
    /** True when the move edits the snapped shape instead of extending the stroke. */
    move(p: ToolPoint): boolean {
      if (snapped) {
        snapped.mark = dragGrip(snapped.base, snapped.grip, p.x - snapped.grab.x, p.y - snapped.grab.y);
        return true;
      }
      if (Math.hypot(p.x - anchor.x, p.y - anchor.y) <= HOLD_PX * env.px) return false;
      const now = performance.now();
      anchor = { x: p.x, y: p.y, at: now };
      tried = false;
      if (ghost?.on) ghost = { ...ghost, on: false, at: now, from: alphaOf(ghost, now) };
      return false;
    },

    /** Draws the stroke (through `drawStroke`), its ghost, or the snapped shape. */
    frame(draw: DrawLive, drawStroke: () => void) {
      const now = performance.now();
      const held = now - anchor.at;
      if (!snapped && !tried && held >= GHOST_MS) {
        tried = true;
        ghost = recognizeHold(now);
      }
      if (!snapped && ghost?.on && held >= SNAP_MS) snap(ghost, now);
      if (snapped) {
        const t = progress(morphIn, now - snapped.at);
        if (t < 1) draw({ ...ink, pts: snapped.blend(t) }, true);
        else draw(snapped.mark);
        return arm(now, t < 1);
      }
      drawStroke();
      const g = ghost;
      const alpha = g ? alphaOf(g, now) : 0;
      if (g && alpha > 0) withAlpha(alpha, () => draw(g.mark));
      arm(now, !!g && progress(g.on ? fadeIn : fadeOut, now - g.at) < 1);
    },

    /** Stops the timers; the shape to commit after the stroke, if any. */
    end(): Snap | null {
      clearTimeout(timer);
      const done = snapped ? { mark: snapped.mark, drop: snapped.drop } : onRelease();
      if (ink.kind === "pen") lastStroke = done ? null : { id: ink.id, at: performance.now() };
      return done;
    },
  };
}
