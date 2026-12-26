import { clamp, mix, plate, round, type Pt } from "./bladeMotion";

const SPEAKER = round([[2.2, 8.6, 1.1], [6.4, 8.6], [12.4, 3.4, 0.9], [12.4, 20.6, 0.9], [6.4, 15.4], [2.2, 15.4, 1.1]]);

/** A strip of half width `h` along the path at(0..1), its ends rounded by `r`. */
export function band(at: (t: number) => Pt, h: number, r: number): Pt[] {
  let len = 0;
  for (let i = 0; i < 24; i++) {
    const [a, b] = [at(i / 24), at((i + 1) / 24)];
    len += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const cap = Array.from({ length: 6 }, (_, i) => [(r * (1 - i / 5) ** 2) / len, h - r * (i / 5) ** 2]);
  const body = Array.from({ length: 31 }, (_, i) => [mix(r / len, 1 - r / len, i / 30), h]);
  const edge = [...[...cap].reverse(), ...body, ...cap.map(([t, u]) => [1 - t, u])];
  const put =
    (way: number) =>
    ([t, u]: number[]): Pt => {
      const [x, y] = at(t);
      const [a, b] = at(t - 0.01);
      const [c, d] = at(t + 0.01);
      const l = Math.hypot(c - a, d - b);
      return [x + (way * u * (d - b)) / l, y - (way * u * (c - a)) / l];
    };
  return [...edge.map(put(1)), ...edge.reverse().map(put(-1))];
}

/** Waves leave the speaker's face and travel outward with the level (0 to 1).
 *  m: how far they have become the mute mark. */
export function drawVolume(level: number, m: number): string {
  const wave = (outer: number, x0: number, x1: number): Pt[][] => {
    const ro = Math.max(1.4, outer);
    const ri = Math.max(1.4, ro - 2.2);
    const open = (Math.PI / 180) * mix(30, 60, clamp((ro - 1.4) / 3.8));
    const h = mix((ro - ri) / 2, 1.6 * Math.SQRT1_2, 1 - (1 - m) ** 3);
    const rm = (ro + ri) / 2;
    const at = (t: number): Pt => {
      const a = mix(-open, open, t);
      return [mix(12.6 + rm * Math.cos(a), mix(x0, x1, t), m), mix(12 + rm * Math.sin(a), mix(9.1, 14.9, t), m)];
    };
    return h > 0.02 ? [band(at, h, 0.6 * clamp(m))] : [];
  };
  const far = mix(1.4, 9.4, clamp(level));
  return plate([SPEAKER, ...wave(far, 21.3, 15.5), ...wave(far - 4.2, 15.5, 21.3)]);
}
