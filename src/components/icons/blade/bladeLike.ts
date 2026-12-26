/** The "Pour" like: molten metal runs in at the notch and the last drop seals the heart; unliking drains it.
 *  Each frame is drawn from one pose, on the 24 grid. */

import { even, swell } from "./bladeControls";
import { clamp, cutBelow, fix, inOut, line, mix, outC, seg, step, type Pt } from "./bladeMotion";
import { BLADE_SHAPES } from "./bladeShapes";

export const LIKE_IDLE = "rgba(255, 255, 255, 0.52)";
const LIKED = "var(--music-accent)";
const WHITE = "#fffaf0";
const PALE = "#fae3b6";
const GOLD = "#f0d09a";
const EMBER = "#c98f4a";

/** Seconds for liking and unliking, and when the thrown sparks leave. */
const LIKE_TIME = 1.05;
const UNLIKE_TIME = 0.38;
const HIT = 0.6;

const ringing = (t: number, fade: number, rate: number) => (t < 0 ? 0 : Math.exp(-fade * t) * Math.cos(rate * t));

/** The left half of a heart outline, from the bottom point round to the notch. */
function halfHeart(c: Pt[]): Pt[] {
  const half: Pt[] = [];
  for (let k = 0; k < 9; k += 3) {
    for (let i = 0; i < 14; i++) {
      const t = i / 14;
      const u = 1 - t;
      const at = (j: 0 | 1) => u ** 3 * c[k][j] + 3 * u * u * t * c[k + 1][j] + 3 * u * t * t * c[k + 2][j] + t ** 3 * c[k + 3][j];
      half.push([at(0), at(1)]);
    }
  }
  return [...half, c[9]];
}

const RIM = halfHeart([[12, 20.8], [5.2, 16.2], [2.3, 12.6], [2.3, 8.7], [2.3, 5.7], [4.6, 3.5], [7.4, 3.5], [9.3, 3.5], [11, 4.5], [12, 6.1]]);
const BORE = halfHeart([[12, 18], [6.9, 14.4], [4.7, 11.5], [4.7, 8.7], [4.7, 7], [5.9, 5.8], [7.5, 5.8], [9.4, 5.8], [10.7, 7.1], [12, 9.7]]);
const SOLID: Pt[] = [...RIM, ...RIM.slice(1, -1).reverse().map(([x, y]): Pt => [24 - x, y])];

/** mouth: half the opening in the notch. top, tip, wide: the falling stream. level: the surface, with slosh and dip
 *  bending it. beadY, bead: the last drop. skin: how deep the white heat goes below the surface. */
function like(t: number) {
  const lands = t - 0.13;
  const end = t - 0.6;
  return {
    mouth: 1.7 * outC(seg(t, 0, 0.09)) * (1 - inOut(seg(t, 0.58, 0.68))),
    tip: mix(-9, 19, seg(t, 0, 0.13) ** 1.5),
    top: mix(-14, 14, seg(t, 0.28, 0.44) ** 1.6),
    wide: 1.35 * seg(t, 0, 0.03) * (1 - seg(t, 0.4, 0.45)),
    level: end < 0 ? mix(20.8, 8.4, Math.sin((seg(t, 0.12, 0.54) * Math.PI) / 2)) : mix(8.4, 2.6, outC(seg(end, 0, 0.16))),
    slosh: lands < 0 ? 0 : 1.9 * seg(lands, 0, 0.1) * Math.exp(-1.9 * lands) * Math.sin(17 * lands),
    dip: (lands < 0 ? 0 : 0.9 * seg(lands, 0, 0.06) * (1 - seg(t, 0.4, 0.5))) + (end < 0 ? 0 : 2 * ringing(end, 14, 26)),
    beadY: mix(-9, 8, seg(t, 0.42, 0.6) ** 1.7),
    bead: 1.75 * outC(seg(t, 0.4, 0.46)) * (t < 0.6 ? 1 : 0),
    skin: 1.7 * seg(t, 0.1, 0.16) * (1 - seg(end, 0, 0.1)) + 18 * outC(seg(end, 0, 0.06)) * (1 - inOut(seg(end, 0.01, 0.4))),
    y: (lands < 0 ? 0 : 0.7 * Math.exp(-7 * lands) * Math.sin(18 * lands)) + (end < 0 ? 0 : 1.7 * Math.exp(-9 * end) * Math.sin(22 * end)),
    z: 1 + (end < 0 ? 0 : 0.17 * Math.exp(-8 * end) * Math.sin(19 * end)),
  };
}

type Pose = ReturnType<typeof like>;

function unlike(t: number): Pose {
  return {
    mouth: 0,
    tip: -9,
    top: -14,
    wide: 0,
    level: mix(2.6, 20.8, seg(t, 0, 0.27) ** 0.9),
    slosh: 0.8 * swell(seg(t, 0, 0.27)) * Math.sin(20 * t),
    dip: 0.6 * swell(seg(t, 0, 0.27)),
    beadY: mix(20, 27, seg(t, 0.16, 0.38) ** 1.8),
    bead: swell(seg(t, 0.12, 0.38)),
    skin: swell(seg(t, 0, 0.27)),
    y: 0,
    z: 1 - 0.04 * swell(seg(t, 0, 0.3)),
  };
}

/** Thrown metal: slim plates that point where they fly, slow down in the air and fall. Each is [x, y, degrees, speed, width, life]. */
const SPARKS = [[11.4, 7, 113, 88, 1.9, 0.4], [12.6, 7, 72, 102, 1.7, 0.42], [11, 6, 131, 128, 1.5, 0.4], [13, 6, 52, 118, 1.5, 0.38]];

/** A path's `d` and its fill. */
export type Layer = [d: string, fill: string];

function spark([x, y, deg, speed, width, life]: number[], age: number): Layer {
  const u = age / life;
  if (u >= 1) return ["", ""];
  const a = (deg * Math.PI) / 180;
  const drag = 5;
  const go = (1 - Math.exp(-drag * age)) / drag;
  const now = Math.exp(-drag * age);
  const vx = Math.cos(a) * speed * now;
  const vy = -Math.sin(a) * speed * now + 170 * age;
  const l = Math.hypot(vx, vy);
  const [dx, dy] = [vx / l, vy / l];
  const w = (width / 2) * (1 - u ** 3);
  const tail = Math.min(speed * go, clamp(l * 0.09, 3, 8)) * (1 - u ** 4);
  const px = x + Math.cos(a) * speed * go;
  const py = y - Math.sin(a) * speed * go + 85 * age * age;
  const at = (along: number, side: number): Pt => [px + dx * along - dy * side, py + dy * along + dx * side];
  return [line([at(0, -w), at(w, 0), at(0, w), at(-tail, 0)]), u < 0.3 ? WHITE : u < 0.65 ? GOLD : EMBER];
}

/** The open mouth's two jaws, the stream, three heats of metal and the last drop. */
function pour(q: Pose): Layer[] {
  const wave = (x: number) => q.slosh * Math.sin((x - 12) * 0.2) + q.dip * Math.cos((x - 12) * 0.55) * Math.exp(-(((x - 12) / 7) ** 2));
  const part = (y: number) => q.mouth * (1 - inOut(seg(y, 5, 17)));
  const cast = SOLID.map(([x, y]): Pt => {
    const to = x + Math.sign(Math.round((x - 12) * 1000)) * part(y);
    return [to, wave(to) - y];
  });
  const metal = (down: number, fill: string): Layer => {
    const got = cutBelow(cast, -(q.level + Math.max(0, down)));
    return [got.length > 2 ? line(even(got, 160).map(([x, y]): Pt => [x, wave(x) - y])) : "", fill];
  };
  const jaw = [...RIM, ...[...BORE].reverse()].map(([x, y]): Pt => [x - part(y), y]);
  const run = q.tip - q.top;
  const flow = Array.from({ length: 21 }, (_, i): Pt => {
    const s = i / 20;
    return [12 + q.wide * Math.min(1, s * 1.6) * Math.sqrt(1 - clamp(((s - 1) * run) / 1.4 + 1) ** 2), q.top + s * run];
  });
  const stream = q.wide > 0.02 && run > 1 ? line([...flow, ...[...flow].reverse().map(([x, y]): Pt => [24 - x, y])]) : "";
  const r = q.bead;
  const y = q.beadY;
  const bead =
    r > 0.05
      ? `M12 ${fix(y - r * 2)}Q${fix(12 + r)} ${fix(y - r * 0.6)} ${fix(12 + r)} ${fix(y)}` +
        `A${fix(r)} ${fix(r)} 0 0 1 ${fix(12 - r)} ${fix(y)}Q${fix(12 - r)} ${fix(y - r * 0.6)} 12 ${fix(y - r * 2)}Z`
      : "";
  return [
    [line(jaw) + line(jaw.map(([x, y]): Pt => [24 - x, y])), LIKE_IDLE],
    [stream, WHITE],
    metal(0, WHITE),
    metal(q.skin * 0.8, PALE),
    metal(q.skin, LIKED),
    [bead, y > 19 ? GOLD : WHITE],
  ];
}

const EMPTY: Layer = ["", ""];
const ENDS = [like(0), unlike(0)];
const KEYS = Object.keys(ENDS[0]) as (keyof Pose)[];

/** One clock, plus what was left over from the pose a click interrupted: the level keeps the share it has already
 *  covered, everything else and every speed settles out on a spring. */
export function makePour(liked: boolean) {
  let on = liked;
  let to = on ? LIKE_TIME : UNLIKE_TIME;
  let t = to;
  let from = ENDS[on ? 0 : 1];
  let now = (on ? like : unlike)(t);
  let was = now;
  let gap = 1;
  let age: number | null = null;
  let rest: Partial<Record<keyof Pose, { x: number; v: number }>> = {};

  const offset = () => Object.values(rest).some((s) => s.x);
  const pose = () => {
    const clip = (on ? like : unlike)(t);
    const a = ENDS[on ? 0 : 1].level;
    const b = ENDS[on ? 1 : 0].level;
    const q = { ...clip };
    for (const k of KEYS) q[k] += rest[k]?.x ?? 0;
    q.level += (from.level - a) * (1 - clamp((clip.level - a) / (b - a)));
    return q;
  };

  return {
    get liked() {
      return on;
    },
    /** `still` goes straight to the resting heart. */
    set(next: boolean, still: boolean) {
      const moving = !still && (t < to || offset());
      on = next;
      to = on ? LIKE_TIME : UNLIKE_TIME;
      t = still ? to : 0;
      const start = ENDS[on ? 0 : 1];
      from = moving ? now : start;
      rest = {};
      if (still) age = null;
      if (moving) {
        for (const k of KEYS) {
          rest[k] = { x: k === "level" ? 0 : now[k] - start[k], v: clamp((now[k] - was[k]) / gap, -30, 30) };
        }
      }
      now = pose();
    },
    /** Returns true once nothing is left to move. */
    run(dt: number) {
      const old = t;
      t = Math.min(to, t + dt);
      if (age !== null) age = age + dt < 0.6 ? age + dt : null;
      if (on && old < HIT && t >= HIT) age = 0;
      const settled = Object.values(rest)
        .map((s) => step(s, 0, [26, 1], dt))
        .every(Boolean);
      was = now;
      now = pose();
      gap = dt || 1;
      return t >= to && settled && age === null;
    },
    /** The sparks, then the heart with its `transform` and `rule`. */
    frame() {
      const sparks = SPARKS.map((s) => (age === null ? EMPTY : spark(s, age)));
      if (t >= to && !offset()) {
        const [{ d }] = BLADE_SHAPES[on ? "heart" : "heart-line"];
        const heart: Layer[] = [[d, "currentColor"], EMPTY, EMPTY, EMPTY, EMPTY, EMPTY];
        return { sparks, heart, transform: "", rule: "evenodd" };
      }
      const move = 12 - 12 * now.z;
      const transform = `translate(${fix(move)} ${fix(12.2 - 12.2 * now.z + now.y)}) scale(${fix(now.z)})`;
      return { sparks, heart: pour(now), transform, rule: "nonzero" };
    },
  };
}
