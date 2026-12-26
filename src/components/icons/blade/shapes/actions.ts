import { BLADE_SHAPES, box, disc, ONE, poly, sector, turnArrow, turned, type BladePart, type Point } from "../bladeShapes";

// Mirroring over the diagonal keeps every "/" cut a "/", which a quarter turn would not.
const swap = (pts: Point[]) => pts.map(([x, y, r]): Point => [y, x, r]);
const mirrorX = (pts: Point[]) => pts.map(([x, y, r]): Point => [24 - x, y, r]);
const up = (pts: Point[]) => poly(...swap(pts));
const down = (pts: Point[]) => turned(swap(pts));

/** Scales around the middle of the grid, then moves that middle to `cx`, `cy`. */
const fit = (pts: Point[], k: number, cx: number, cy: number) =>
  pts.map(([x, y, r = 0]): Point => [cx + (x - 12) * k, cy + (y - 12) * k, r * k]);

const spin = (pts: Point[], deg: number) => {
  const c = Math.cos((deg * Math.PI) / 180);
  const s = Math.sin((deg * Math.PI) / 180);
  return pts.map(([x, y, r]): Point => [12 + (x - 12) * c - (y - 12) * s, 12 + (x - 12) * s + (y - 12) * c, r]);
};
const xy = (x: number, y: number, deg = 0) => {
  const [[px, py]] = spin([[x, y]], deg);
  return `${Math.round(px * 100) / 100} ${Math.round(py * 100) / 100}`;
};

const one = (p: string, d: string): BladePart[] => [{ p, d }];
const pair = (pts: Point[]): BladePart[] => [{ p: "a", d: poly(...pts) }, { p: "b", d: turned(pts) }];

/** Points left. `arm` is half its height, `s` the 45 degree step across its thickness. */
const chevron = (x: number, arm = 8.5, s = 2.4): Point[] => [
  [x + arm, 12 - arm, 0.8], [x + arm + s, 12 - arm + s, 0.8], [x + 2 * s, 12],
  [x + arm + s, 12 + arm - s, 0.8], [x + arm, 12 + arm, 0.8], [x, 12, 0.9],
];
const CHEVRON = chevron(6.55);
const CHEVRON_1 = chevron(4.3, 7.4, 2);
const CHEVRON_2 = chevron(10.6, 7.4, 2);

type ArrowSize = { tip?: number; tail?: number; axis?: number; arm?: number; s?: number; w?: number };
/** The chevron with a shaft, also pointing left. */
const arrow = ({ tip = 2.7, tail = 21.3, axis = 12, arm = 8, s = 2.3, w = 3.2 }: ArrowSize = {}): Point[] => [
  [tip, axis, 0.9], [tip + arm, axis - arm, 0.8], [tip + arm + s, axis - arm + s, 0.8], [tip + 2 * s + w / 2, axis - w / 2],
  [tail, axis - w / 2, 0.7], [tail, axis + w / 2, 0.7], [tip + 2 * s + w / 2, axis + w / 2],
  [tip + arm + s, axis + arm - s, 0.8], [tip + arm, axis + arm, 0.8],
];
const SMALL = { arm: 4.6, s: 2, w: 2.8 };

/** Solid headed arrow on the "/" diagonal, pointing up right. */
const dart = (tip: number, reach: number, w: number, tail: number): Point[] => {
  const over = ([x, y, r]: Point): Point => [24 - y, 24 - x, r];
  const wing: Point = [tip - reach, 24 - tip, 0.7];
  const neck: Point = [tip - reach / 2 - w, 24 - tip + reach / 2 - w];
  const end: Point = [tail, 24 - 2 * w - tail, 0.6];
  return [wing, [tip, 24 - tip, 1.4], over(wing), over(neck), over(end), end, neck];
};

/** Check mark, placed by its bottom corner. */
const tick = (x: number, y: number, short: number, long: number, s: number): Point[] => [
  [x - short, y - short, s / 3], [x - short + s, y - short - s, s / 3], [x, y - 2 * s],
  [x + long - s, y - long - s, s / 3], [x + long, y - long, s / 3], [x, y, s / 3],
];
const cross = (cx: number, cy: number, h: number, s: number, r = 0.7): Point[] => [
  [cx - h, cy - h + s, r], [cx - h + s, cy - h, r], [cx, cy - s], [cx + h - s, cy - h, r], [cx + h, cy - h + s, r], [cx + s, cy],
  [cx + h, cy + h - s, r], [cx + h - s, cy + h, r], [cx, cy + s], [cx - h + s, cy + h, r], [cx - h, cy + h - s, r], [cx - s, cy],
];
const upright = (cx: number, cy: number, h: number, w: number) =>
  poly(...fit(spin(cross(12, 12, (h + w / 2) * Math.SQRT1_2, w * Math.SQRT1_2), 45), 1, cx, cy));
const slab = (x: number, y: number, w: number, h: number) =>
  poly([x + h, y, 0.7], [x + w, y, 0.7], [x + w - h, y + h, 0.7], [x, y + h, 0.7]);

/** Arc with an arrowhead at its clockwise end. */
function swoosh(from: number, to: number) {
  const at = (r: number, deg: number, round = 0): Point => {
    const a = (deg * Math.PI) / 180;
    return [12 + r * Math.cos(a), 12 + r * Math.sin(a), round];
  };
  const [ox, oy] = at(9.4, from);
  const [ix, iy] = at(6.6, from);
  const head = poly(at(9.4, to), at(12, to, 0.6), at(9.2, to + 39, 0.8), at(4, to, 0.6), at(6.6, to));
  return `M${xy(ox, oy)}A9.4 9.4 0 0 1 ${head.slice(1, -1)}A6.6 6.6 0 0 0 ${xy(ix, iy)}Z`;
}
const hook = (way: 1 | -1) => {
  const x = (v: number) => (way === 1 ? v : Math.round((24 - v) * 100) / 100);
  const s = way === 1 ? 1 : 0;
  return `M${x(9)} 14.4Q${x(9)} 15.3 ${x(8.3)} 14.8L${x(2.9)} 9.8Q${x(2.2)} 9.2 ${x(2.9)} 8.6L${x(8.3)} 3.6Q${x(9)} 3 ${x(9)} 3.9V7.7H${x(14.9)}A6.7 6.7 0 0 ${s} ${x(14.9)} 21.1H${x(way === 1 ? 8.2 : 11.2)}L${x(way === 1 ? 11.2 : 8.2)} 18.1H${x(14.9)}A3.7 3.7 0 0 ${1 - s} ${x(14.9)} 10.7H${x(9)}Z`;
};

/** Text row ending on the cut, the same plate `queue` is made of. */
const row = (y: number, end: number, start = 3, h = 2.8) =>
  poly([start, y, 1.1], [end, y, 0.5], [end - h, y + h, 0.2], [start, y + h, 1.1]);
const rows = (...list: [y: number, end: number, start?: number][]) => list.map((r, i): BladePart => ({ p: "abc"[i], d: row(...r) }));
const QUEUE_ROWS: BladePart[] = BLADE_SHAPES.queue.slice(0, 3);
const MARKED_ROWS = rows([3.8, 21.4, 11.6], [10.1, 21.4, 11.6], [16.4, 21.4, 11.6]);
const TWO: Point[] = [
  [2.8, 12.6, 0.7], [7.8, 12.6, 1.6], [7.8, 16.3, 0.7], [5.8, 18.2], [8, 18.2, 0.3], [8, 20.4, 0.3],
  [2.6, 20.4, 0.3], [2.6, 18.2, 0.3], [5.5, 15.4], [5.5, 14.8], [2.8, 14.8, 0.3],
];

const circled = (glyph: string) => one("face", disc(12, 12, 9.7) + glyph);
const bang = (y: number) => poly([10.5, y, 0.7], [13.5, y, 0.7], [13.5, y + 5.2], [10.5, y + 8.2]) + disc(12, y + 10.5, 1.6);

const CLIP: BladePart = { p: "clip", d: box(8.2, 2.2, 7.6, 4.8, 1.5) };
const CLIP_NOTCH: Point[] = [[3.4, 4, 2.4], [6.6, 4, 0.2], [6.6, 8.6, 1.2], [17.4, 8.6, 1.2], [17.4, 4, 0.2], [20.6, 4, 2.4]];
const board = (glyph: string): BladePart[] => [
  { p: "board", d: poly(...CLIP_NOTCH, [20.6, 21.8, 2.8], [3.4, 21.8, 2.8]) + glyph },
  CLIP,
];

const STRIKE: BladePart = { p: "strike", d: poly(...spin([[0.4, 10.8, 0.7], [23.6, 10.8, 0.7], [23.6, 13.2, 0.7], [0.4, 13.2, 0.7]], -45)) };
const BELL: Point[] = [
  [8.2, 2.4, 3.4], [15.8, 2.4, 3.4], [18.8, 6.2, 3.2], [18.8, 11.6, 1.5], [21.2, 16, 0.9], [21.2, 17.4, 0.9],
  [2.8, 17.4, 0.9], [2.8, 16, 0.9], [5.2, 11.6, 1.5], [5.2, 6.2, 3.2],
];
const CLAPPER: BladePart = { p: "clapper", d: "M8.2 19.2H15.8A3.9 3 0 0 1 8.2 19.2Z" };
const LID = "A10.55 10.55 0 0 1";

const CURSOR: Point[] = [[3.2, 3.2, 1.5], [21.2, 9.6, 1], [13.4, 13.4, 0.5], [9.6, 21.2, 1]];
const ray = (deg: number) => poly(...fit(spin([[5, 11, 0.7], [8, 11, 0.7], [8, 13, 0.7], [5, 13, 0.7]], deg), 1, 9, 9));
const DOOR: Point[] = [[2.6, 2.8, 2.8], [10.8, 2.8], [8, 5.6], [5.4, 5.6, 0.6], [5.4, 18.4, 0.6], [10.8, 18.4], [8, 21.2], [2.6, 21.2, 2.8]];

const sliders = (place: (pts: Point[]) => Point[]) =>
  [[5.2, 15.2], [12, 8.8], [18.8, 14]].map(([y, knob], i): BladePart => {
    const [[kx, ky]] = place([[knob, y]]);
    const track = (from: number, to: number, l: number, r: number) =>
      poly(...place([[from, y - 1.3, l], [to, y - 1.3, r], [to, y + 1.3, r], [from, y + 1.3, l]]));
    return { p: "abc"[i], d: track(2.5, knob - 4.4, 0.9, 0.3) + disc(kx, ky, 2.9) + track(knob + 4.4, 21.5, 0.3, 0.9) };
  });

const CROP: Point[] = [
  [5, 2, 0.7], [7.9, 2, 0.7], [7.9, 5], [17.87, 5], [14.97, 7.9], [7.9, 7.9],
  [7.9, 14.97], [5, 17.87], [5, 7.9], [2, 7.9, 0.7], [2, 5, 0.7], [5, 5],
];
const HOURGLASS: Point[] = [
  [4.4, 2.4, 1.1], [19.6, 2.4, 1.1], [19.6, 5.2, 1.1], [17.8, 5.2], [17.8, 6.6, 1.2], [13.1, 12, 0.4], [17.8, 17.4, 1.2], [17.8, 18.8], [19.6, 18.8, 1.1], [19.6, 21.6, 1.1],
  [4.4, 21.6, 1.1], [4.4, 18.8, 1.1], [6.2, 18.8], [6.2, 17.4, 1.2], [10.9, 12, 0.4], [6.2, 6.6, 1.2], [6.2, 5.2], [4.4, 5.2, 1.1],
];
const LINK = "M11.6 6.2H8.2A5.8 5.8 0 0 0 8.2 17.8H8.8L11.6 15H8.2A3 3 0 0 1 8.2 9H8.8Z";
const LINK_BACK = "M12.4 17.8H15.8A5.8 5.8 0 0 0 15.8 6.2H15.2L12.4 9H15.8A3 3 0 0 1 15.8 15H15.2Z";
const FRAME = box(3, 3, 18, 18, 3.2) + box(5.8, 5.8, 12.4, 12.4, 1.2);
const CORNER: Point[] = [[3, 3, 2.4], [8, 3, 0.4], [8, 5.7, 0.4], [5.7, 5.7, 0.5], [5.7, 8, 0.4], [3, 8, 0.4]];

/** Finger ring and shank of one scissor half, lying flat with its blade to the right. */
const shank = (deg: number, ...end: [number, number][]) => {
  const [[x, y]] = spin([[3.31, 12]], deg);
  const blade = end.map(([ex, ey]) => xy(ex, ey, deg)).join("L");
  return `M${xy(6.8, 10.5, deg)}L${blade}L${xy(6.8, 13.5, deg)}A3.8 3.8 0 1 1 ${xy(6.8, 10.5, deg)}Z${disc(x, y, 1.6)}`;
};
const clip = (x: number, y: number) => xy(x, y, 45);

export const ACTION_SHAPES = {
  Search: BLADE_SHAPES.search,
  Settings: BLADE_SHAPES.settings,
  Plus: BLADE_SHAPES.plus,
  Ellipsis: BLADE_SHAPES.more,
  Expand: BLADE_SHAPES.expand,
  LayoutGrid: BLADE_SHAPES["view-grid"],
  List: BLADE_SHAPES["view-list"],
  AlignJustify: BLADE_SHAPES["view-compact"],
  ListVideo: BLADE_SHAPES.queue,

  ChevronLeft: one("chevron", poly(...CHEVRON)),
  ChevronRight: one("chevron", turned(CHEVRON)),
  ChevronUp: one("chevron", up(CHEVRON)),
  ChevronDown: one("chevron", down(CHEVRON)),
  ChevronsUp: [{ p: "a", d: up(CHEVRON_1) }, { p: "b", d: up(CHEVRON_2) }],
  ChevronsDown: [{ p: "a", d: down(CHEVRON_1) }, { p: "b", d: down(CHEVRON_2) }],

  ArrowLeft: one("arrow", poly(...arrow())),
  ArrowRight: one("arrow", turned(arrow())),
  ArrowUp: one("arrow", up(arrow())),
  ArrowDown: one("arrow", down(arrow())),
  ArrowUpDown: [{ p: "up", d: up(arrow({ ...SMALL, axis: 7 })) }, { p: "down", d: down(arrow({ ...SMALL, axis: 7 })) }],
  ArrowUpRight: one(
    "arrow",
    poly([6.2, 4.4, 0.8], [19.6, 4.4, 1.4], [19.6, 17.8, 0.8], [16.4, 17.8, 0.8], [16.4, 9.86], [6.66, 19.6, 0.7], [4.4, 17.34, 0.7], [14.14, 7.6], [6.2, 7.6, 0.8]),
  ),
  MoveUpRight: one("arrow", poly(...dart(21.2, 10, 1.1, 2.8))),
  ArrowUpToLine: [
    { p: "line-l", d: poly([2.5, 2.6, 1], [13.9, 2.6], [10.9, 5.6], [2.5, 5.6, 1]) },
    { p: "line-r", d: poly([16.1, 2.6], [21.5, 2.6, 1], [21.5, 5.6, 1], [13.1, 5.6]) },
    { p: "arrow", d: up(arrow({ tip: 7.4, tail: 21.8, arm: 7 })) },
  ],
  ArrowDownToLine: [
    { p: "line-l", d: poly([7.9, 21.4], [2.5, 21.4, 1], [2.5, 18.4, 1], [10.9, 18.4]) },
    { p: "line-r", d: poly([21.5, 21.4, 1], [10.1, 21.4], [13.1, 18.4], [21.5, 18.4, 1]) },
    { p: "arrow", d: down(arrow({ tip: 7.4, tail: 21.8, arm: 7 })) },
  ],
  ArrowDownAZ: [
    { p: "arrow", d: down(arrow({ ...SMALL, axis: 17.6 })) },
    {
      p: "a",
      d:
        poly([15.6, 2.6, 0.6], [18.8, 2.6, 0.6], [21.8, 10.8, 0.5], [19.3, 10.8, 0.4], [18.7, 9.2], [15.7, 9.2], [15.1, 10.8, 0.4], [12.6, 10.8, 0.5]) +
        poly([17.2, 4.8], [18, 7.2], [16.4, 7.2]),
    },
    {
      p: "z",
      d: poly([13.2, 13.2, 0.5], [21.2, 13.2, 0.5], [21.2, 15.2, 0.3], [16.9, 19.2], [21.2, 19.2, 0.4], [21.2, 21.4, 0.5], [13, 21.4, 0.5], [13, 19.4, 0.3], [17.3, 15.4], [13.2, 15.4, 0.4]),
    },
  ],
  Minimize2: pair(dart(10.8, 8.4, 1.3, 2.6)),
  RotateCw: one("ring", turnArrow(1)),
  RotateCcw: one("ring", turnArrow(-1)),
  RefreshCw: [{ p: "a", d: swoosh(192, 308) }, { p: "b", d: swoosh(12, 128) }],
  Undo2: one("hook", hook(1)),
  Redo2: one("hook", hook(-1)),
  Loader2: one("arc", sector(12, 12, [6.8, 9.6], [-90, 170])),

  Check: one("check", poly(...tick(9.2, 19.6, 7.1, 12.7, 2.2))),
  CheckCheck: [
    { p: "a", d: poly(...tick(6.3, 15.6, 4.2, 8.4, 1.9)) },
    { p: "b", d: poly(...tick(12.8, 18.6, 3.7, 9.2, 1.9)) },
  ],
  X: one("x", poly(...cross(12, 12, 8, 2.3, 0.8))),
  Minus: one("bar", slab(2.6, 10.3, 18.8, 3.4)),
  Equal: [{ p: "a", d: slab(2.6, 6.3, 18.8, 3.4) }, { p: "b", d: slab(2.6, 14.3, 18.8, 3.4) }],
  Slash: one("line", poly([16.7, 3, 0.6], [21, 3, 1.4], [21, 7.3, 0.6], [7.3, 21, 0.6], [3, 21, 1.4], [3, 16.7, 0.6])),
  MoreVertical: [4.8, 12, 19.2].map((y, i) => ({ p: "abc"[i], d: disc(12, y, 2.1) })),
  GripVertical: [8.2, 15.8].map((x, i) => ({ p: "ab"[i], d: [5, 12, 19].map((y) => disc(x, y, 1.9)).join("") })),

  Circle: one("ring", disc(12, 12, 9.5) + disc(12, 12, 6.7)),
  CircleCheck: circled(poly(...tick(10.6, 16.9, 4.2, 6.7, 1.7))),
  CircleX: circled(poly(...cross(12, 12, 4.7, 1.7))),
  CircleUserRound: circled(`${disc(12, 9.2, 3.3)}M5.8 17.1C7.3 15 9.5 14 12 14S16.7 15 18.2 17.1A8 8 0 0 1 5.8 17.1Z`),
  AlertCircle: circled(bang(6)),
  AlertTriangle: one("face", poly([12, 1.6, 2.6], [22.9, 21.2, 2.6], [1.1, 21.2, 2.6]) + bang(7.6)),
  Info: circled(
    disc(12, 7.1, 1.7) +
      poly([9, 10.4, 0.6], [13.5, 10.4, 0.3], [13.5, 15.4], [15.2, 15.4, 0.6], [15.2, 17.8, 0.6], [9, 17.8, 0.6], [9, 15.4, 0.6], [10.6, 15.4], [10.6, 12.8], [9, 12.8, 0.6]),
  ),
  CircleHelp: circled("M7.8 9.7a4.2 4.2 0 1 1 5.5 4v.5h-2.7v-2.9q2.6-.2 2.6-1.6a1.3 1.3 0 0 0-2.6 0z" + disc(12, 17.2, 1.6)),
  Clock: circled(poly([10.6, 5.6, 0.6], [13.4, 5.6, 0.6], [13.4, 11.3], [17.1, 15, 0.6], [15.1, 17, 0.6], [10.6, 12.5])),
  Ban: circled("M15.7 6.3A6.8 6.8 0 0 0 6.3 15.7ZM8.3 17.7A6.8 6.8 0 0 0 17.7 8.3Z"),
  Timer: [
    { p: "crown", d: box(8.6, 1.6, 6.8, 2.5, 0.9) },
    { p: "face", d: disc(12, 13.9, 8) + poly([15.4, 8.5, 0.6], [17.4, 10.5, 0.6], [12.9, 15, 0.8], [10.9, 13, 0.8]) },
    { p: "button", d: poly(...fit(spin([[21.4, 10.1, 0.6], [23.7, 10.1, 0.7], [23.7, 13.9, 0.7], [21.4, 13.9, 0.6]], -45), 1, 12, 13.9)) },
  ],
  Hourglass: one("glass", poly(...HOURGLASS)),

  ListOrdered: [{ p: "one", d: poly(...fit(ONE, 1.28, 5.6, 7)) }, { p: "two", d: poly(...TWO) }, ...MARKED_ROWS],
  ListChecks: [
    { p: "check-a", d: poly(...tick(5.1, 9.9, 2.8, 4.7, 1.7)) },
    { p: "check-b", d: poly(...tick(5.1, 20.1, 2.8, 4.7, 1.7)) },
    ...MARKED_ROWS,
  ],
  ListPlus: [...QUEUE_ROWS, { p: "plus", d: upright(17.6, 16.8, 4.6, 2.8) }],
  ListMinus: [...QUEUE_ROWS, { p: "minus", d: box(13.4, 15.4, 8.4, 2.8, 0.9) }],
  ListMusic: [...QUEUE_ROWS, { p: "note", d: "M18.9 18.8A2.8 2.8 0 1 1 16.5 16.03V9.9L21.9 11.9V14.9L18.9 13.8Z" }],
  ListStart: [...QUEUE_ROWS, { p: "arrow", d: up(arrow({ ...SMALL, tip: 9.6, axis: 17.4 })) }],
  ListEnd: [...rows([4.8, 11.4], [11.1, 13.6], [17.4, 21.4]), { p: "arrow", d: down(arrow({ ...SMALL, tip: 9.6, axis: 6.6 })) }],
  ListTree: [
    ...rows([3.4, 18.4], [10.1, 21.4, 10.4], [16.8, 21.4, 10.4]),
    {
      p: "branch",
      d: poly([4, 7.9, 0.3], [6.5, 7.9, 0.3], [6.5, 10.3], [8.7, 10.3, 0.3], [8.7, 12.7, 0.3], [6.5, 12.7], [6.5, 17], [8.7, 17, 0.3], [8.7, 19.4, 0.3], [4, 19.4, 1.8]),
    },
  ],
  ListFilter: [
    { p: "a", d: slab(1.8, 4.2, 20.4, 2.9) },
    { p: "b", d: slab(5, 10.55, 14, 2.9) },
    { p: "c", d: slab(8.2, 16.9, 7.6, 2.9) },
  ],
  AlignLeft: [21.2, 14, 21.2, 11].map((end, i) => ({ p: "abcd"[i], d: row(3.2 + i * 5, end, 2.8, 2.6) })),
  TextSearch: [
    ...rows([3.8, 21.4], [10.1, 11.6], [16.4, 9.8]),
    { p: "lens", d: disc(16.2, 14, 4.7) + disc(16.2, 14, 2.3) },
    { p: "handle", d: poly([20.3, 16.7, 0.3], [22.6, 19, 1], [20.9, 20.7, 1], [18.6, 18.4, 0.3]) },
  ],

  Clipboard: board(
    poly([7, 11.6, 0.7], [17.2, 11.6, 0.4], [15, 13.8], [7, 13.8, 0.7]) + poly([7, 16.2, 0.7], [13.4, 16.2, 0.4], [11.2, 18.4], [7, 18.4, 0.7]),
  ),
  ClipboardCopy: board(down(arrow({ tip: 4.2, tail: 13.4, arm: 4.4, s: 1.8, w: 2.4 }))),
  ClipboardPaste: [
    { p: "board", d: poly(...CLIP_NOTCH, [20.6, 9.8], [11.4, 9.8, 1.6], [9.6, 11.6], [9.6, 21.8], [3.4, 21.8, 2.8]) },
    CLIP,
    { p: "sheet", d: box(11.4, 11.6, 10.4, 10.6, 2.2) },
  ],
  Copy: [
    { p: "back", d: poly([2.4, 2.4, 2.8], [16.4, 2.4], [12, 6.8], [6.8, 6.8, 0.8], [6.8, 12], [2.4, 16.4]) },
    { p: "front", d: box(8.8, 8.8, 12.8, 12.8, 2.8) },
  ],

  Shield: [
    { p: "a", d: poly([12, 2.2, 0.9], [18.39, 4.48], [6.1, 16.77], [3.6, 14.66, 2.6], [3.6, 5.2, 1.2]) },
    { p: "b", d: poly([20.07, 5.06], [20.4, 5.3], [20.4, 14.8, 4.6], [12, 21.9, 1.2], [7.33, 17.8]) },
  ],
  ShieldCheck: one(
    "shield",
    poly([12, 2.2, 0.9], [20.4, 5.2, 1.2], [20.4, 14.8, 4.6], [12, 21.9, 1.2], [3.6, 14.8, 4.6], [3.6, 5.2, 1.2]) + poly(...tick(10.7, 16.4, 4, 6.3, 1.7)),
  ),
  Lock: [
    { p: "shackle", d: "M6.6 9V7.8A5.4 5.4 0 0 1 17.4 7.8V9H14.6V7.8A2.6 2.6 0 0 0 9.4 7.8V9Z" },
    { p: "body", d: box(3.8, 10.7, 16.4, 11.1, 2.8) + box(10.6, 13.7, 2.8, 5.2, 1.4) },
  ],
  Unlock: [
    { p: "shackle", d: "M11 9V7.4A5.3 5.3 0 0 1 21.6 7.4V9.6L18.8 12.4V7.4A2.5 2.5 0 0 0 13.8 7.4V9Z" },
    { p: "body", d: box(2.2, 10.7, 14.8, 11.1, 2.8) + box(8.2, 13.7, 2.8, 5.2, 1.4) },
  ],
  Bell: [{ p: "bell", d: poly(...BELL) }, CLAPPER],
  BellRing: [
    { p: "bell", d: poly(...fit(BELL, 0.72, 12, 12.3)) },
    { p: "clapper", d: "M9 18H15A3.1 2.8 0 0 1 9 18Z" },
    { p: "wave-l", d: sector(12, 11, [7.8, 10.2], [175, 232]) },
    { p: "wave-r", d: sector(12, 11, [7.8, 10.2], [-52, 5]) },
  ],
  BellOff: [
    { p: "a", d: poly([8.2, 2.4, 3.4], [15.15, 2.4, 2.7], [16.66, 3.65], [2.9, 17.4], [2.8, 16, 0.9], [5.2, 11.6, 1.5], [5.2, 6.2, 3.2]) },
    { p: "b", d: poly([18.8, 8.88], [18.8, 11.6, 1.5], [21.2, 16, 0.9], [21.2, 17.4, 0.9], [10.3, 17.4]) },
    CLAPPER,
    STRIKE,
  ],
  Eye: one("eye", `M2 12${LID} 22 12${LID} 2 12Z${disc(12, 12, 4.5)}${disc(12, 12, 2.3)}`),
  EyeOff: [
    { p: "a", d: `M2 12${LID} 15.07 5.25L12.58 7.74A4.3 4.3 0 0 0 7.74 12.58L4.38 15.94${LID} 2 12Z` },
    { p: "b", d: `M22 12${LID} 8.93 18.75L11.42 16.26A4.3 4.3 0 0 0 16.26 11.42L19.62 8.06${LID} 22 12Z` },
    STRIKE,
  ],

  MousePointer2: one("cursor", poly(...CURSOR)),
  MousePointerClick: [
    { p: "cursor", d: poly(...fit(CURSOR, 0.7, 15.2, 15.2)) },
    { p: "rays", d: [-45, 0, 45, 90, 135].map(ray).join("") },
  ],
  LogOut: [{ p: "door", d: poly(...DOOR) }, { p: "arrow", d: turned(arrow({ tip: 2, tail: 15.8, arm: 6, w: 3 })) }],
  LogIn: [{ p: "door", d: turned(DOOR) }, { p: "arrow", d: turned(arrow({ tip: 8.4, tail: 22, arm: 6, w: 3 })) }],
  ExternalLink: [
    {
      p: "frame",
      d: poly([2.4, 5, 3], [10.6, 5], [7.8, 7.8], [5.2, 7.8, 0.8], [5.2, 18.8, 0.8], [16.2, 18.8, 0.8], [16.2, 16.2], [19, 13.4], [19, 21.6, 3], [2.4, 21.6, 3]),
    },
    { p: "arrow", d: poly(...dart(21.6, 8.8, 1.1, 9.4)) },
  ],
  Share: [
    {
      p: "tray",
      d: poly([3.4, 9.6, 2.6], [9, 9.6], [6.2, 12.4], [6.2, 19.2, 0.6], [17.8, 19.2, 0.6], [17.8, 12.4], [15, 12.4], [17.8, 9.6], [20.6, 9.6, 2.6], [20.6, 22, 3], [3.4, 22, 3]),
    },
    { p: "arrow", d: up(arrow({ tip: 1.4, tail: 15.8, arm: 4.8, s: 2, w: 2.8 })) },
  ],
  SlidersHorizontal: sliders((pts) => pts),
  SlidersVertical: sliders(swap),

  Trash2: [
    { p: "lid", d: poly([2.8, 5, 0.9], [7.8, 5], [9.2, 2.2, 0.9], [14.8, 2.2, 0.9], [16.2, 5], [21.2, 5, 0.9], [21.2, 7.8, 0.9], [2.8, 7.8, 0.9]) },
    {
      p: "can",
      d:
        poly([4.4, 9.6, 0.3], [19.6, 9.6, 0.3], [18.5, 21.8, 2.6], [5.5, 21.8, 2.6]) +
        poly([9.2, 12.4, 0.5], [11.2, 12.4, 0.5], [10.9, 19, 0.5], [8.9, 19, 0.5]) +
        poly([13.2, 12.4, 0.5], [15.2, 12.4, 0.5], [14.9, 19, 0.5], [12.9, 19, 0.5]),
    },
  ],
  Pencil: [
    { p: "body", d: poly(...spin([[-1.4, 12, 1.2], [4.6, 8.5, 0.6], [15.6, 8.5], [15.6, 15.5], [4.6, 15.5, 0.6]], -45)) },
    { p: "cap", d: poly(...spin([[17.5, 8.5], [22, 8.5, 1.8], [22, 15.5, 1.8], [17.5, 15.5]], -45)) },
  ],
  Pen: [
    {
      p: "nib",
      d: poly(...spin([[-1.4, 11.3], [7, 5.6, 2.6], [14.6, 7.6, 0.4], [14.6, 16.4, 0.4], [7, 18.4, 2.6], [-1.4, 12.7], [5.4, 12.7], [7.4, 14.1, 0.4], [9.5, 12, 0.4], [7.4, 9.9, 0.4], [5.4, 11.3]], -45)),
    },
    { p: "collar", d: poly(...spin([[16.6, 7.6, 0.4], [21, 7.6, 1.2], [21, 16.4, 1.2], [16.6, 16.4, 0.4]], -45)) },
  ],
  Type: one(
    "t",
    poly([3.2, 3.2, 1], [20.8, 3.2, 1], [20.8, 8.8, 0.5], [18, 8.8, 0.5], [16.4, 6.4], [13.8, 6.4], [13.8, 17.8], [16.4, 17.8, 0.5], [16.4, 20.8, 0.9], [7.6, 20.8, 0.9], [7.6, 17.8, 0.5], [10.2, 17.8], [10.2, 6.4], [7.6, 6.4], [6, 8.8, 0.5], [3.2, 8.8, 0.5]),
  ),
  Square: one("frame", FRAME),
  SquarePlus: [{ p: "frame", d: FRAME }, { p: "plus", d: upright(12, 12, 4.4, 2.6) }],
  SquareDashed: [
    { p: "corners", d: poly(...CORNER) + turned(CORNER) + poly(...mirrorX(CORNER)) + turned(mirrorX(CORNER)) },
    { p: "dashes", d: box(10, 3, 4, 2.7, 0.4) + box(10, 18.3, 4, 2.7, 0.4) + box(3, 10, 2.7, 4, 0.4) + box(18.3, 10, 2.7, 4, 0.4) },
  ],
  Crop: pair(CROP),
  Scissors: [
    { p: "a", d: shank(-45, [25.4, 10.5], [22.4, 13.5]) },
    { p: "b", d: shank(45, [8.9, 10.5], [8.9, 13.5]) + poly(...spin([[15.1, 10.5], [22.4, 10.5], [25.4, 13.5], [15.1, 13.5]], 45)) },
  ],
  Paperclip: one(
    "clip",
    `M${clip(6.1, 6.4)}L${clip(6.1, 16.4)}A5.9 5.9 0 0 0 ${clip(17.9, 16.4)}L${clip(17.9, 5.8)}A3.6 3.6 0 0 0 ${clip(10.7, 5.8)}L${clip(10.7, 15.4)}L${clip(13.3, 15.4)}L${clip(13.3, 5.8)}A1 1 0 0 1 ${clip(15.3, 5.8)}L${clip(15.3, 16.4)}A3.3 3.3 0 0 1 ${clip(8.7, 16.4)}L${clip(8.7, 6.4)}Z`,
  ),
  Link2: [{ p: "a", d: LINK }, { p: "bar", d: box(8, 10.7, 8, 2.6, 0.9) }, { p: "b", d: LINK_BACK }],
  Layers: [
    { p: "top", d: poly([12, 2, 0.8], [21.8, 7.2, 0.8], [12, 12.4, 0.8], [2.2, 7.2, 0.8]) },
    ...[10.6, 15.3].map((y, i) => ({
      p: "bc"[i],
      d: poly([4.9, y], [12, y + 3.8, 0.8], [19.1, y], [21.8, y + 1.5, 0.8], [12, y + 6.7, 0.8], [2.2, y + 1.5, 0.8]),
    })),
  ],
  Pin: one(
    "pin",
    poly(...spin([[6.6, 3, 0.9], [17.4, 3, 0.9], [17.4, 6, 0.9], [15.6, 6], [15.6, 11.2], [18.8, 14.2, 0.6], [18.8, 17, 0.8], [13.4, 17], [13.4, 23.6], [12, 25.6, 0.4], [10.6, 23.6], [10.6, 17], [5.2, 17, 0.8], [5.2, 14.2, 0.6], [8.4, 11.2], [8.4, 6], [6.6, 6, 0.9]], 45)),
  ),
  PanelTop: [
    { p: "top-l", d: poly([2.5, 3.4, 2.4], [10.6, 3.4], [5.4, 8.6], [2.5, 8.6, 0.4]) },
    { p: "top-r", d: poly([12.8, 3.4], [21.5, 3.4, 2.8], [21.5, 8.6, 0.4], [7.6, 8.6]) },
    {
      p: "body",
      d: poly([2.5, 10.4, 0.4], [5.1, 10.4, 0.4], [5.1, 18, 0.8], [18.9, 18, 0.8], [18.9, 10.4, 0.4], [21.5, 10.4, 0.4], [21.5, 20.6, 2.8], [2.5, 20.6, 2.8]),
    },
  ],
  AppWindow: [
    { p: "bar", d: poly([2.5, 3.4, 2.8], [21.5, 3.4, 2.8], [21.5, 9, 0.4], [2.5, 9, 0.4]) + disc(6.4, 6.3, 1.2) + disc(10.2, 6.3, 1.2) },
    { p: "body", d: poly([2.5, 10.7, 0.4], [21.5, 10.7, 0.4], [21.5, 20.6, 2.8], [2.5, 20.6, 2.8]) },
  ],
  SearchX: [{ p: "lens", d: disc(10.5, 10.5, 8.2) + poly(...cross(10.5, 10.5, 4.2, 1.6)) }, BLADE_SHAPES.search[1]],
  CalendarPlus: [
    {
      p: "head",
      d: poly([2.8, 4.2, 2.4], [6.4, 4.2], [6.4, 2, 0.7], [9.2, 2, 0.7], [9.2, 4.2], [14.8, 4.2], [14.8, 2, 0.7], [17.6, 2, 0.7], [17.6, 4.2], [21.2, 4.2, 2.4], [21.2, 8.4, 0.4], [2.8, 8.4, 0.4]),
    },
    { p: "body", d: poly([2.8, 10, 0.4], [21.2, 10, 0.4], [21.2, 21.8, 2.8], [2.8, 21.8, 2.8]) + upright(12, 15.9, 4, 2.4) },
  ],
  ToggleRight: one("pill", `M8.4 5.6H15.6A6.4 6.4 0 0 1 15.6 18.4H8.4A6.4 6.4 0 0 1 8.4 5.6Z${disc(15.6, 12, 3.9)}`),
} satisfies Record<string, BladePart[]>;
