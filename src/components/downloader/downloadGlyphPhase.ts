/** Which part of the download button's animation is playing. Pure: the component feeds it time and facts. */
import { inOut } from "@/components/icons/blade/bladeMotion";
import { INTRO_S, OUTRO_S } from "./downloadGlyphMotion";

const DRAIN_S = 0.3;

export type GlyphInput = {
  /** Something is downloading, or finished and still held on the button. */
  work: boolean;
  /** All of it finished well; only the hold is left. */
  done: boolean;
  /** 0 to 1 across the jobs in `ids`. */
  pct: number;
  ids: string;
  /** A download is beginning now, as opposed to one found already under way. */
  starts: boolean;
  /** The overlay covers the button's job: show the plain icon and play nothing. */
  hidden: boolean;
  reduce: boolean;
};

export type GlyphState = {
  phase: "rest" | "intro" | "undo" | "loading" | "drain" | "outro";
  t: number;
  shown: number;
  target: number;
  /** Where the drain started. */
  from: number;
  ids: string;
  /** How the work last looked, which picks the ending once it is gone. */
  won: boolean;
};

const REST: GlyphState = { phase: "rest", t: 0, shown: 0, target: 0, from: 0, ids: "", won: false };

/** The ring never runs backwards unless a job joins the ones being measured. */
function aim(s: GlyphState, input: GlyphInput): GlyphState {
  if (!input.work) return s.won ? { ...s, target: 1 } : s;
  const added = input.ids.split(" ").some((id) => id && !s.ids.split(" ").includes(id));
  const target = input.done ? 1 : added ? input.pct : Math.max(s.target, input.pct);
  return { ...s, target, ids: input.ids, won: input.done };
}

const loadingAt = (s: GlyphState): GlyphState => ({ ...s, phase: "loading", t: 0, shown: s.target });

/** What a button that has just appeared shows: nothing plays on mount. */
export function initialGlyph(input: GlyphInput): GlyphState {
  return input.work ? loadingAt(aim(REST, input)) : REST;
}

function glide(shown: number, target: number, dt: number): number {
  const diff = target - shown;
  const step = Math.max(Math.abs(diff) * (1 - Math.exp(-8 * dt)), 0.4 * dt);
  return step >= Math.abs(diff) ? target : shown + Math.sign(diff) * step;
}

type Step = (s: GlyphState, input: GlyphInput, dt: number) => GlyphState;

const STEPS: Record<GlyphState["phase"], Step> = {
  rest: (s, input) => {
    if (!input.work) return REST;
    return input.starts ? { ...s, phase: "intro", t: 0, shown: 0 } : loadingAt(s);
  },
  intro: (s, input, dt) => {
    if (!input.work && !s.won) return { ...s, phase: "undo" };
    const t = s.t + dt;
    return t < INTRO_S ? { ...s, t } : { ...s, phase: "loading", t: 0 };
  },
  undo: (s, input, dt) => {
    if (input.work) return { ...s, phase: "intro" };
    const t = s.t - dt * 1.2;
    return t > 0 ? { ...s, t } : REST;
  },
  loading: (s, input, dt) => {
    if (!input.work && !s.won) return { ...s, phase: "drain", t: 0, from: s.shown };
    const shown = glide(s.shown, s.target, dt);
    return !input.work && shown >= 1 ? { ...s, phase: "outro", t: 0, shown } : { ...s, shown };
  },
  drain: (s, input, dt) => {
    if (input.work) return { ...s, phase: "loading", t: 0 };
    const t = s.t + dt;
    return t < DRAIN_S ? { ...s, t, shown: s.from * (1 - inOut(t / DRAIN_S)) } : { ...s, phase: "outro", t: 0, shown: 0 };
  },
  outro: (s, input, dt) => {
    const t = s.t + dt;
    if (t < OUTRO_S) return { ...s, t };
    // A download that arrived meanwhile gets its own swoop once this one has landed.
    return input.work ? { ...s, phase: "intro", t: 0, shown: 0 } : REST;
  },
};

export function stepGlyph(prev: GlyphState, input: GlyphInput, dt: number): GlyphState {
  if (input.hidden) return input.work ? prev : REST;
  const s = aim(prev, input);
  if (input.reduce) return input.work ? loadingAt(s) : REST;
  return STEPS[s.phase](s, input, dt);
}

/** False once another frame would draw the same picture, so the loop can stop. */
export function glyphMoving(s: GlyphState, input: GlyphInput): boolean {
  if (input.hidden || s.phase === "rest") return false;
  if (s.phase !== "loading") return true;
  return s.shown !== s.target || !input.work;
}
