/** RuForge's own icon set, drawn on a 24 grid: solid plates sliced by the logo's 45 degree cut.
 *  Pure data with erasable types only, so the asset bake script can import it straight into Node. */

export type Point = [x: number, y: number, radius?: number];
export type BladePart = { p: string; d: string };

const n = (v: number) => String(Math.round(v * 100) / 100);

/** Closed polygon with an optional rounding radius on each corner. */
export function poly(...pts: Point[]): string {
  const out = pts.map(([x, y, r = 0], i) => {
    if (!r) return `${n(x)} ${n(y)}`;
    const toward = ([tx, ty]: Point) => {
      const len = Math.hypot(tx - x, ty - y);
      const k = Math.min(r, len / 2) / len;
      return `${n(x + (tx - x) * k)} ${n(y + (ty - y) * k)}`;
    };
    const from = toward(pts[(i + pts.length - 1) % pts.length]);
    return `${from}Q${n(x)} ${n(y)} ${toward(pts[(i + 1) % pts.length])}`;
  });
  return `M${out.join("L")}Z`;
}

/** The same polygon turned half a circle around the middle of the grid. */
export const turned = (pts: Point[]) => poly(...pts.map(([x, y, r]): Point => [24 - x, 24 - y, r]));

export const box = (x: number, y: number, w: number, h: number, r = 0) =>
  poly([x, y, r], [x + w, y, r], [x + w, y + h, r], [x, y + h, r]);

export const disc = (x: number, y: number, r: number) =>
  `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;

/** Slice of a ring between two angles, in degrees clockwise from the right. */
export function sector(cx: number, cy: number, [inner, outer]: [number, number], [from, to]: [number, number]) {
  const at = (r: number, deg: number) => {
    const a = (deg * Math.PI) / 180;
    return `${n(cx + r * Math.cos(a))} ${n(cy + r * Math.sin(a))}`;
  };
  const big = to - from > 180 ? 1 : 0;
  return `M${at(outer, from)}A${outer} ${outer} 0 ${big} 1 ${at(outer, to)}L${at(inner, to)}A${inner} ${inner} 0 ${big} 0 ${at(inner, from)}Z`;
}

/** Three quarter ring whose end grows into an arrowhead, in one outline. `way` 1 turns clockwise. */
export function turnArrow(way: 1 | -1): string {
  const x = (v: number) => n(12 + v * way);
  const sweep = way === 1 ? 1 : 0;
  return `M${x(7.97)} 8.4A9.2 9.2 0 1 ${sweep} ${x(0)} 3.8L${x(0)} 1.5Q${x(0)} .7 ${x(0.7)} 1.1L${x(5.3)} 4.4Q${x(6)} 4.9 ${x(5.3)} 5.4L${x(0.7)} 8.7Q${x(0)} 9.1 ${x(0)} 8.3L${x(0)} 6A7 7 0 1 ${1 - sweep} ${x(6.06)} 9.5Z`;
}

const CUT = 0.8;
type Side = 1 | -1;

/** Where the centre cut crosses a circle: `end` 1 is its upper right end, `side` 1 its lower right edge. */
function onCut(radius: number, end: Side, side: Side): [number, number] {
  const along = Math.sqrt(radius * radius - CUT * CUT) * end * Math.SQRT1_2;
  const off = CUT * side * Math.SQRT1_2;
  return [12 + along + off, 12 - along + off];
}

const other = (side: Side): Side => (side === 1 ? -1 : 1);

/** Half of a cog with eight teeth. The cut runs through two valleys, so a half turn lands on itself. */
function halfCog(side: Side): string {
  const [tip, valley, hole] = [10.1, 7.7, 3.3];
  const start = side === 1 ? -45 : 135;
  const at = (r: number, deg: number, round: number): Point => {
    const a = ((start + deg) * Math.PI) / 180;
    return [12 + r * Math.cos(a), 12 + r * Math.sin(a), round];
  };
  const teeth = [22.5, 67.5, 112.5, 157.5].flatMap((m) => [
    at(valley, m - 14, 0.5),
    at(tip, m - 9.5, 1),
    at(tip, m + 9.5, 1),
    at(valley, m + 14, 0.5),
  ]);
  const rim = poly(onCut(valley, side, side), ...teeth, onCut(valley, other(side), side));
  const [ax, ay] = onCut(hole, other(side), side);
  const [bx, by] = onCut(hole, side, side);
  return rim.replace(/Z$/, `L${n(ax)} ${n(ay)}A${hole} ${hole} 0 0 0 ${n(bx)} ${n(by)}Z`);
}

function halfDisc(radius: number, side: Side): string {
  const [ax, ay] = onCut(radius, side, side);
  const [bx, by] = onCut(radius, other(side), side);
  return `M${n(ax)} ${n(ay)}A${radius} ${radius} 0 0 1 ${n(bx)} ${n(by)}Z`;
}

const LENS_HANDLE = poly([18.57, 16.03, 0.4], [22.67, 20.13, 1.7], [20.13, 22.67, 1.7], [16.03, 18.57, 0.4]);
const PLUS: Point[] = [[10.2, 3, 1.2], [13.8, 3, 1.2], [13.8, 9.1], [9.1, 13.8], [3, 13.8, 1.2], [3, 10.2, 1.2], [10.2, 10.2]];
const CORNER: Point[] = [[12.4, 3, 0.7], [21, 3, 1.4], [21, 11.6, 0.7], [18, 8.6], [14.6, 12, 0.6], [12, 9.4, 0.6], [15.4, 6]];
export const LOOP: Point[] = [[2.4, 12.2], [2.4, 4.9, 3.8], [15.2, 4.9], [15.2, 2.2, 0.6], [21, 6.2, 0.8], [15.2, 10.2, 0.6], [15.2, 7.5], [5, 7.5, 1.4], [5, 9.6]];
const BRACKET: Point[] = [[3, 3.5, 1.4], [9.6, 3.5], [7, 6.1], [5.6, 6.1], [5.6, 17.9], [9.6, 17.9], [7, 20.5], [3, 20.5, 1.4]];
const FIFTEEN =
  poly([7.9, 11.7, 0.2], [9.7, 10.3, 0.2], [10.8, 10.3, 0.2], [10.8, 16.3, 0.2], [9.1, 16.3, 0.2], [9.1, 12.4], [7.9, 13.2, 0.2]) +
  "M12.3 10.3h3.8v1.5h-2.4l-.1.8c1.8-.3 3 .6 3 1.9 0 1.4-1.1 2.1-2.5 2.1-1 0-1.8-.3-2.4-.8l.8-1.3c.4.4.9.6 1.5.6s.9-.2.9-.6-.4-.6-1-.6c-.4 0-.8.1-1.2.3l-.7-.4z";
const HEART =
  "M12 20.8C5.2 16.2 2.3 12.6 2.3 8.7c0-3 2.3-5.2 5.1-5.2 1.9 0 3.6 1 4.6 2.6 1-1.6 2.7-2.6 4.6-2.6 2.8 0 5.1 2.2 5.1 5.2 0 3.9-2.9 7.5-9.7 12.1z";

export const NEXT: Point[] = [[3.6, 4, 1.6], [15.6, 12, 1.2], [3.6, 20, 1.6]];
export const NEXT_BAR: Point[] = [[17.4, 5.8, 0.6], [20.6, 3.8, 0.6], [20.6, 18.2, 0.6], [17.4, 20.2, 0.6]];
export const RISE: Point[] = [[2.5, 16.3, 0.9], [4.66, 16.3], [15.86, 5.1], [16.6, 5.1], [16.6, 2.6, 0.6], [22, 6.4, 0.8], [16.6, 10.2, 0.6], [16.6, 8.04], [5.74, 18.9], [2.5, 18.9, 0.9]];
export const ONE: Point[] = [[9.8, 10.6, 0.3], [12, 9, 0.3], [13.6, 9, 0.5], [13.6, 15.1, 0.5], [11.3, 15.1, 0.5], [11.3, 11.7], [10.6, 12.2, 0.3]];

const viewRow =(p: string, y: number): BladePart => ({
  p,
  d:
    poly([2.8, y, 0.8], [8.2, y], [4.6, y + 3.6], [2.8, y + 3.6, 0.8]) +
    poly([10.4, y], [21.2, y, 0.8], [21.2, y + 3.6, 0.8], [6.8, y + 3.6]),
});

export const BLADE_SHAPES = {
  download: [
    {
      p: "arrow",
      d: poly([9.6, 2, 1], [14.4, 2, 1], [14.4, 9.6], [19.2, 6.9, 0.6], [19.2, 11.5, 0.6], [12, 17.4, 0.8], [4.8, 11.5, 0.6], [4.8, 6.9, 0.6], [9.6, 9.6]),
    },
    { p: "tray-l", d: poly([2.5, 18.6, 0.5], [13.9, 18.6], [10.9, 21.6], [2.5, 21.6, 2]) },
    { p: "tray-r", d: poly([16.1, 18.6], [21.5, 18.6, 0.5], [21.5, 21.6, 2], [13.1, 21.6]) },
  ],
  videos: [
    {
      p: "bar",
      d:
        poly([2.5, 3.4, 1.6], [9.2, 3.4], [4.2, 8.4], [2.5, 8.4, 0.4]) +
        poly([11.4, 3.4], [16, 3.4], [11, 8.4], [6.4, 8.4]) +
        poly([18.2, 3.4], [21.5, 3.4, 1.6], [21.5, 8.4, 0.4], [13.2, 8.4]),
    },
    {
      p: "body",
      d:
        poly([2.5, 10.2, 0.4], [21.5, 10.2, 0.4], [21.5, 21.3, 3], [2.5, 21.3, 3]) +
        poly([10, 12.7, 0.4], [15.2, 15.75, 0.5], [10, 18.8, 0.4]),
    },
  ],
  explorer: [
    { p: "lens", d: disc(10.5, 10.5, 8.2) + poly([8.3, 6.9, 0.5], [14.5, 10.5, 0.6], [8.3, 14.1, 0.5]) },
    { p: "handle", d: LENS_HANDLE },
  ],
  games: [
    {
      p: "a",
      d: "M13.4 6H8.2C5.4 6 4 7.6 3.4 10L2 16c-.5 2.4 2.4 3.8 4 1.9l2.1-2.5h.6zM6.85 7.65h1.5v1.9h1.9v1.5h-1.9v1.9h-1.5v-1.9h-1.9v-1.5h1.9z",
    },
    {
      p: "b",
      d: `M15.3 6h.5C18.6 6 20 7.6 20.6 10L22 16c.5 2.4-2.4 3.8-4 1.9l-2.1-2.5h-5.3z${disc(15.1, 12.1, 1.15)}${disc(17.6, 9.3, 1.15)}`,
    },
  ],
  settings: [
    { p: "a", d: halfCog(-1) },
    { p: "b", d: halfCog(1) },
  ],
  "music-home": [
    { p: "roof", d: poly([12, 2.5, 0.7], [13.55, 4.05, 0.4], [4.05, 13.55, 0.7], [2.5, 12, 0.7]) },
    {
      p: "body",
      d: poly([14.65, 5.15, 0.4], [21.7, 12.2, 0.9], [19.6, 12.9, 0.3], [19.6, 21.3, 2.6], [14.2, 21.3], [14.2, 15.4, 1.2], [10.4, 15.4, 1.2], [10.4, 21.3], [5, 21.3, 2.6], [5, 14.8, 0.4]),
    },
  ],
  "music-explore": [
    { p: "disc", d: disc(12, 12, 9.6) + poly([17, 7, 0.4], [13.7, 13.7, 0.3], [7, 17, 0.4], [10.3, 10.3, 0.3]) },
  ],
  "music-library": [
    { p: "a", d: poly([2.8, 6.8, 0.4], [6.4, 3.2, 0.4], [6.4, 20.8, 0.8], [2.8, 20.8, 0.8]) },
    { p: "b", d: poly([8.4, 6.8, 0.4], [12, 3.2, 0.4], [12, 20.8, 0.8], [8.4, 20.8, 0.8]) },
    { p: "lean", d: poly([13.69, 4.75, 0.8], [17.15, 3.75, 0.8], [21.73, 19.7, 0.8], [18.27, 20.7, 0.8]) },
  ],
  search: [
    { p: "lens", d: disc(10.5, 10.5, 8.2) + disc(10.5, 10.5, 5.3) },
    { p: "handle", d: LENS_HANDLE },
  ],
  plus: [
    { p: "a", d: poly(...PLUS) },
    { p: "b", d: turned(PLUS) },
  ],
  expand: [
    { p: "a", d: poly(...CORNER) },
    { p: "b", d: turned(CORNER) },
  ],
  storage: [
    { p: "lid", d: poly([5.4, 3.8, 1.6], [18.6, 3.8, 1.6], [21.5, 11.2, 0.6], [2.5, 11.2, 0.6]) },
    {
      p: "base",
      d: poly([2.5, 13, 0.4], [21.5, 13, 0.4], [21.5, 20.4, 2.8], [2.5, 20.4, 2.8]) + disc(17.5, 16.7, 1.3) + box(5.8, 15.9, 6.4, 1.6, 0.8),
    },
  ],
  back: [
    { p: "chevron", d: poly([15.2, 3.5, 0.8], [17.6, 5.9, 0.8], [11.5, 12], [17.6, 18.1, 0.8], [15.2, 20.5, 0.8], [6.7, 12, 0.9]) },
  ],
  "view-list": [viewRow("a", 3.6), viewRow("b", 10.2), viewRow("c", 16.8)],
  "view-compact": [
    { p: "a", d: box(2.8, 3.2, 18.4, 2.6, 0.9) },
    { p: "b", d: box(2.8, 8.2, 18.4, 2.6, 0.9) },
    { p: "c", d: box(2.8, 13.2, 18.4, 2.6, 0.9) },
    { p: "d", d: box(2.8, 18.2, 18.4, 2.6, 0.9) },
  ],
  "view-grid": [
    { p: "a", d: box(3, 3, 8, 8, 1.8) },
    { p: "b", d: box(13, 3, 8, 8, 1.8) },
    { p: "c", d: box(3, 13, 8, 8, 1.8) },
    { p: "d", d: box(13, 13, 8, 8, 1.8) },
  ],
  "view-banners": [
    { p: "a", d: poly([3, 3, 1.8], [15, 3], [7, 11], [3, 11, 1.8]) + poly([17.3, 3], [21, 3, 1.8], [21, 11, 1.8], [9.3, 11]) },
    { p: "b", d: poly([3, 13, 1.8], [15, 13], [7, 21], [3, 21, 1.8]) + poly([17.3, 13], [21, 13, 1.8], [21, 21, 1.8], [9.3, 21]) },
  ],
  prev: [
    { p: "tri", d: poly([20.4, 4, 1.6], [20.4, 20, 1.6], [8.4, 12, 1.2]) },
    { p: "bar", d: poly([3.4, 5.8, 0.6], [6.6, 3.8, 0.6], [6.6, 18.2, 0.6], [3.4, 20.2, 0.6]) },
  ],
  next: [
    { p: "tri", d: poly(...NEXT) },
    { p: "bar", d: poly(...NEXT_BAR) },
  ],
  shuffle: [
    {
      p: "rise",
      d: poly(...RISE),
    },
    {
      p: "fall",
      d:
        poly([2.5, 5.1, 0.9], [5.74, 5.1], [9.72, 9.08], [7.88, 10.92], [4.66, 7.7], [2.5, 7.7, 0.9]) +
        poly([13.72, 13.08], [16.6, 15.96], [16.6, 13.8, 0.6], [22, 17.6, 0.8], [16.6, 21.4, 0.6], [16.6, 18.9], [15.86, 18.9], [11.88, 14.92]),
    },
  ],
  loop: [
    { p: "a", d: poly(...LOOP) },
    { p: "b", d: turned(LOOP) },
  ],
  lyrics: [
    { p: "head", d: disc(15.5, 8.5, 6) },
    { p: "handle", d: poly([8.14, 11.46, 0.9], [12.54, 15.86, 0.9], [4.3, 21.2, 1], [2.8, 19.7, 1]) },
  ],
  queue: [
    { p: "a", d: poly([3, 3.8, 1.1], [21.4, 3.8, 0.5], [18.6, 6.6, 0.2], [3, 6.6, 1.1]) },
    { p: "b", d: poly([3, 10.1, 1.1], [13.6, 10.1, 0.3], [10.8, 12.9, 0.2], [3, 12.9, 1.1]) },
    { p: "c", d: poly([3, 16.4, 1.1], [11.4, 16.4, 0.3], [8.6, 19.2, 0.2], [3, 19.2, 1.1]) },
    { p: "tri", d: poly([14.4, 11.4, 0.9], [22, 16.2, 0.9], [14.4, 21, 0.9]) },
  ],
  more: [
    { p: "a", d: disc(4.8, 12, 2.1) },
    { p: "b", d: disc(12, 12, 2.1) },
    { p: "c", d: disc(19.2, 12, 2.1) },
  ],
  volume: [
    { p: "speaker", d: poly([2.2, 8.6, 1.1], [6.4, 8.6], [12.4, 3.4, 0.9], [12.4, 20.6, 0.9], [6.4, 15.4], [2.2, 15.4, 1.1]) },
    { p: "wave-1", d: sector(12.6, 12, [3, 5.2], [-60, 60]) },
    { p: "wave-2", d: sector(12.6, 12, [7.2, 9.4], [-60, 60]) },
    {
      p: "mute",
      d: poly([14.7, 9.9, 0.6], [16.3, 8.3, 0.6], [18.4, 10.4], [20.5, 8.3, 0.6], [22.1, 9.9, 0.6], [20, 12], [22.1, 14.1, 0.6], [20.5, 15.7, 0.6], [18.4, 13.6], [16.3, 15.7, 0.6], [14.7, 14.1, 0.6], [16.8, 12]),
    },
  ],
  heart: [{ p: "heart", d: HEART }],
  "heart-line": [
    {
      p: "heart",
      d: `${HEART}M12 18C6.9 14.4 4.7 11.5 4.7 8.7c0-1.7 1.2-2.9 2.8-2.9 1.9 0 3.2 1.3 4.5 3.9 1.3-2.6 2.6-3.9 4.5-3.9 1.6 0 2.8 1.2 2.8 2.9 0 2.8-2.2 5.7-7.3 9.3z`,
    },
  ],
  mini: [
    {
      p: "frame",
      d: poly([2.5, 4, 3], [21.5, 4, 3], [21.5, 10], [19.1, 10], [19.1, 6.4, 0.9], [4.9, 6.4, 0.9], [4.9, 17.6, 0.9], [10, 17.6], [10, 20], [2.5, 20, 3]),
    },
    { p: "inset", d: box(11.8, 11.8, 10, 8.4, 1.8) },
  ],
  rewind: [
    { p: "ring", d: turnArrow(-1) },
    { p: "count", d: FIFTEEN },
  ],
  forward: [
    { p: "ring", d: turnArrow(1) },
    { p: "count", d: FIFTEEN },
  ],
  section: [
    { p: "a", d: poly(...BRACKET) },
    { p: "b", d: turned(BRACKET) },
    { p: "tri", d: poly([9.6, 8.4, 0.6], [15.4, 12, 0.7], [9.6, 15.6, 0.6]) },
  ],
  speed: [
    { p: "gauge", d: sector(12, 14, [7.2, 9.8], [155, 385]) },
    { p: "needle", d: poly([11.2, 8.4, 0.5], [12.8, 8.4, 0.5], [14.1, 14.6, 1.6], [12, 16.4, 1.2], [9.9, 14.6, 1.6]) },
  ],
  comments: [
    {
      p: "bubble",
      d:
        poly([2.5, 3.4, 3.4], [21.5, 3.4, 3.4], [21.5, 17.2, 3.4], [11.8, 17.2], [6.8, 22.2, 0.6], [6.8, 17.2], [2.5, 17.2, 3.4]) +
        box(6.6, 7.4, 10.8, 1.9, 0.9) +
        box(6.6, 11.3, 6.8, 1.9, 0.9),
    },
  ],
  captions: [
    {
      p: "plate",
      d:
        box(2.5, 4.2, 19, 15.6, 3.2) +
        poly([5.8, 12.6, 0.8], [12, 12.6], [9.8, 14.8], [5.8, 14.8, 0.8]) +
        poly([14.2, 12.6], [18.2, 12.6, 0.8], [18.2, 14.8, 0.8], [12, 14.8]),
    },
  ],
  stop: [
    { p: "a", d: halfDisc(9.4, -1) },
    { p: "b", d: halfDisc(9.4, 1) },
  ],
} satisfies Record<string, BladePart[]>;

export type BladeName = keyof typeof BLADE_SHAPES;

/** @public What sits inside the loop while it repeats everything, or just the one track. For the bake script. */
export const LOOP_CENTER = {
  all: disc(12, 12, 2.1),
  one: poly(...ONE),
} as const;

/** @public Two blades that swap between a triangle and a pair of bars, as the bake script draws them. */
export const PLAY_PAUSE = {
  play: ["M6.4 3.6L14.2 8.3L10.4 12.1L6.4 16.1Z", "M15.9 9.3L20.4 12L6.4 20.4L6.4 18.8Z"],
  pause: ["M6 5.2L9.8 3.6L9.8 18.8L6 20.4Z", "M14.2 5.2L18 3.6L18 18.8L14.2 20.4Z"],
} as const;
