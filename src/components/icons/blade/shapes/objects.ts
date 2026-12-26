import { BLADE_SHAPES, LOOP_CENTER, PLAY_PAUSE, box, disc, poly, sector, turned, type BladePart, type Point } from "../bladeShapes";

export const draw = (parts: Record<string, string>): BladePart[] => Object.entries(parts).map(([p, d]) => ({ p, d }));

export const move = (pts: Point[], x: number, y: number, scale = 1) =>
  pts.map(([px, py, r = 0]): Point => [x + px * scale, y + py * scale, r * scale]);

/** Tools lie along the "/" diagonal: `u` runs up it from the middle of the grid, `v` runs across it. */
export const lean = (...pts: Point[]) =>
  pts.map(([u, v, r]): Point => [12 + (u + v) * Math.SQRT1_2, 12 + (v - u) * Math.SQRT1_2, r]);

const arc = (cx: number, cy: number, r: number, from: number, to: number): Point[] => {
  const steps = Math.ceil(Math.abs(to - from) / 8);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
};

/** Keeps what lies on one side of the "/" line x + y = at. Side -1 is the upper left. */
function clip(pts: Point[], at: number, side: 1 | -1): string {
  const depth = ([x, y]: Point) => (x + y - at) * side;
  const kept = pts.flatMap((b, i): Point[] => {
    const a = pts[(i + pts.length - 1) % pts.length];
    const [da, db] = [depth(a), depth(b)];
    const k = da / (da - db);
    const edge: Point[] = da < 0 !== db < 0 ? [[a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]] : [];
    return db < 0 ? edge : [...edge, b];
  });
  return poly(...kept);
}

/** Slices an outline in two with the "/" cut. */
const slice = (pts: Point[], at: number, gap = 2.26) =>
  [clip(pts, at - gap / 2, -1), clip(pts, at + gap / 2, 1)] as const;

const mirror = (d: string) => d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${Number((24 - x).toFixed(2))} ${y}`);
const LEAF = "M11.2 6.4C8.8 4.5 6 3.8 3.5 3.8C2.9 3.8 2.4 4.3 2.4 4.9L2.4 17C2.4 17.6 2.9 18.1 3.5 18.1C6.2 18.1 8.9 19 11.2 20.9Z";
const LOBE =
  "M11.2 4.6C11.2 3.2 10.1 2.5 8.9 2.5C7.3 2.5 6.2 3.5 6.1 5C4.5 5.3 3.7 6.6 4 8.1C2.8 8.9 2.3 10.2 2.5 11.7C2.4 13.4 2.9 14.7 4.1 15.4C4 17.2 5 18.5 6.6 18.7C6.9 20.5 8 21.5 9.2 21.5C10.4 21.5 11.2 20.6 11.2 19.4Z";

export const CHECK: Point[] = [[-4.3, 0.4, 0.5], [-2.8, -1.1, 0.5], [-1.1, 0.6], [2.8, -3.3, 0.5], [4.3, -1.8, 0.5], [-1.1, 3.6, 0.4]];
const CROSS: Point[] = [[-3.4, -1.9, 0.5], [-1.9, -3.4, 0.5], [0, -1.5], [1.9, -3.4, 0.5], [3.4, -1.9, 0.5], [1.5, 0], [3.4, 1.9, 0.5], [1.9, 3.4, 0.5], [0, 1.5], [-1.9, 3.4, 0.5], [-3.4, 1.9, 0.5], [-1.5, 0]];
export const ADD: Point[] = [[-1.1, -3.6, 0.6], [1.1, -3.6, 0.6], [1.1, -1.1], [3.6, -1.1, 0.6], [3.6, 1.1, 0.6], [1.1, 1.1], [1.1, 3.6, 0.6], [-1.1, 3.6, 0.6], [-1.1, 1.1], [-3.6, 1.1, 0.6], [-3.6, -1.1, 0.6], [-1.1, -1.1]];
export const DOWN: Point[] = [[-1.2, -4.2, 0.4], [1.2, -4.2, 0.4], [1.2, -0.6], [4.1, -0.6, 0.6], [0, 4, 0.6], [-4.1, -0.6, 0.6], [-1.2, -0.6]];
const UP = DOWN.map(([x, y, r]): Point => [-x, -y, r]);
const RIGHT = DOWN.map(([x, y, r]): Point => [y, -x, r]);

const OFF_BAR = poly(...lean([-12.4, -1.1, 1.1], [12.4, -1.1, 1.1], [12.4, 1.1, 1.1], [-12.4, 1.1, 1.1]));
const OFF_GAP = 7.2;
const off = (pts: Point[], hole = "") => {
  const [a, b] = slice(pts, 24, OFF_GAP);
  return draw({ a: a + hole, b, bar: OFF_BAR });
};

const signal = (inner: number, outer: number) => [...arc(12, 19.6, outer, 222, 318), ...arc(12, 19.6, inner, 318, 222)];

const FOLD = poly([4, 7.7, 0.4], [9.2, 2.5, 0.4], [9.2, 7.7, 0.4]);
const PAGE = poly([10.8, 2.5], [20, 2.5, 2.6], [20, 21.5, 2.6], [4, 21.5, 2.6], [4, 9.3], [10.8, 9.3]);
const file = (hole: string) => draw({ fold: FOLD, page: PAGE + hole });

const FOLDER: Point[] = [[2.5, 3.6, 2], [11.4, 3.6], [11.4, 6.2], [21.5, 6.2, 2.4], [21.5, 20.4, 2.6], [2.5, 20.4, 2.6]];
export const folder = (hole: string) => {
  const [tab, body] = slice(FOLDER, 15);
  return draw({ tab, body: body + hole });
};

const person = (badge: string) =>
  draw({
    head: disc(8.9, 7.3, 4.5),
    torso: poly([1.6, 21.3, 1.2], [1.6, 13.4, 5.6], [16.2, 13.4, 5.6], [16.2, 21.3, 1.2]),
    badge,
  });

const picture = (x = 0, y = 0, scale = 1) =>
  draw({
    sky:
      poly(...move([[2.5, 3.4, 3], [21.5, 3.4, 3], [21.5, 14.2], [15.6, 8.3, 0.7], [9.1, 14.8], [6.6, 12.3, 0.5], [2.5, 16.4]], x, y, scale)) +
      disc(x + 8 * scale, y + 7.9 * scale, 1.9 * scale),
    ridge: poly(...move([[2.5, 18.7], [6.6, 14.6, 0.5], [9.1, 17.1], [15.6, 10.6, 0.7], [21.5, 16.5], [21.5, 20.6, 3], [2.5, 20.6, 3]], x, y, scale)),
  });

export const cloud = (y: number, ...notch: Point[]): Point[] =>
  move([...arc(7, 13.4, 4.5, 90, 260.2), ...arc(12.2, 9.6, 6, 186.1, 358), ...arc(17.3, 13.6, 4.3, -78, 90), ...notch], 0, y);

/** Notehead around the foot of a stem. Starts at the stem's right edge and ends 2.4 to its left. */
const NOTEHEAD = "a3.7 2.9 -22 1 1 -2.4 -2.47";

export const THUMB: Point[] = [[8, 11.2, 0.4], [11.7, 2.6, 0.9], [15.6, 3.4, 2.4], [14.4, 9.2], [22, 9.2, 2.4], [19.8, 21.2, 2.6], [8, 21.2, 0.4]];
export const CUFF: Point[] = [[2.4, 10.8, 1.4], [6.3, 10.8, 0.4], [6.3, 21.2, 0.4], [2.4, 21.2, 1.4]];

/** Four pointed glint with hollow sides. */
export const glint = (x: number, y: number, r: number) => {
  const at = (px: number, py: number) => `${Number((x + px * r).toFixed(2))} ${Number((y + py * r).toFixed(2))}`;
  const side = (ax: number, ay: number, bx: number, by: number) => `Q${at((ax + bx) * 0.18, (ay + by) * 0.18)} ${at(bx, by)}`;
  return `M${at(0, -1)}${side(0, -1, 1, 0)}${side(1, 0, 0, 1)}${side(0, 1, -1, 0)}${side(-1, 0, 0, -1)}Z`;
};

/** Points that alternate between an outer and an inner radius. */
const spikes = (count: number, cy: number, [tip, valley]: [number, number], [tipRound, valleyRound]: [number, number]) =>
  Array.from({ length: count * 2 }, (_, i): Point => {
    const a = ((i * 180) / count - 90) * (Math.PI / 180);
    const r = i % 2 ? valley : tip;
    return [12 + r * Math.cos(a), cy + r * Math.sin(a), i % 2 ? valleyRound : tipRound];
  });

const DOLLAR = poly([9, 8, 1.5], [11.1, 8], [11.1, 6.3, 0.3], [12.9, 6.3, 0.3], [12.9, 8], [15, 8, 0.3], [15, 9.8, 0.3], [10.9, 9.8], [10.9, 11.1], [15, 11.1, 1.5], [15, 16, 1.5], [12.9, 16], [12.9, 17.7, 0.3], [11.1, 17.7, 0.3], [11.1, 16], [9, 16, 0.3], [9, 14.2, 0.3], [13.1, 14.2], [13.1, 12.9], [9, 12.9, 1.5]);

const level = (x: number, reach: number) =>
  poly([x, 12.9 - reach, 0.7], [x + 2.4, 11.1 - reach, 0.7], [x + 2.4, 11.1 + reach, 0.7], [x, 12.9 + reach, 0.7]);

const wave = (y: number) =>
  `M2.5 ${y}c1.6-2 3.2-2 4.75-.9s3.15 1.1 4.75-.1 3.2-1.9 4.75-.8 3.2 1 4.75-.4v3c-1.6 1.6-3.2 1.7-4.75.6s-3.15-.8-4.75.4-3.2 1.3-4.75.2-3.15-.9-4.75 1z`;

const hemisphere = (y: number, sweep: 0 | 1) => {
  const back = 1 - sweep;
  const pole = sweep ? 2.4 : 21.6;
  return (
    `M2.43 ${y}A9.6 9.6 0 0 ${sweep} 12 ${pole}A5.3 9.6 0 0 ${back} 6.72 ${y}Z` +
    `M8.31 ${y}A3.7 9.6 0 0 ${sweep} 12 ${pole}A3.7 9.6 0 0 ${sweep} 15.69 ${y}Z` +
    `M17.28 ${y}A5.3 9.6 0 0 ${back} 12 ${pole}A9.6 9.6 0 0 ${sweep} 21.57 ${y}Z`
  );
};

const TAG: Point[] = [[2.6, 2.6, 2.4], [11.6, 2.6, 1.2], [22, 13, 1.8], [13, 22, 1.8], [2.6, 11.6, 1.2]];
const CLOTH: Point[] = [[7.3, 3.4, 0.3], [21.4, 3.4, 0.9], [17.8, 9, 0.6], [21.4, 14.6, 0.9], [7.3, 14.6, 0.3]];
const PLUG: Point[] = [[3.6, 2.2, 0.5], [7.2, 2.2, 0.5], [7.2, 4.6], [9, 4.6, 1], [9, 11, 2.2], [1.8, 11, 2.2], [1.8, 4.6, 1], [3.6, 4.6]];
const SCAN_CUT: Point[] = [[2.5, 2.5, 2.8], [8.6, 2.5], [6.2, 4.9], [4.9, 4.9, 0.8], [4.9, 6.2], [2.5, 8.6]];
const SCAN: Point[] = [[15.4, 2.5, 0.4], [21.5, 2.5, 2.8], [21.5, 8.6, 0.4], [19.1, 8.6, 0.4], [19.1, 4.9, 0.8], [15.4, 4.9, 0.4]];

const speaker = BLADE_SHAPES.volume;

export const OBJECT_SHAPES = {
  Play: draw({ a: PLAY_PAUSE.play[0], b: PLAY_PAUSE.play[1] }),
  Pause: draw({ a: PLAY_PAUSE.pause[0], b: PLAY_PAUSE.pause[1] }),
  Download: BLADE_SHAPES.download,
  Heart: BLADE_SHAPES["heart-line"],
  Volume2: speaker.filter(({ p }) => p !== "mute"),
  VolumeX: speaker.filter(({ p }) => p === "speaker" || p === "mute"),
  Shuffle: BLADE_SHAPES.shuffle,
  Repeat: BLADE_SHAPES.loop,
  Repeat1: [...BLADE_SHAPES.loop, { p: "one", d: LOOP_CENTER.one }],
  SkipBack: BLADE_SHAPES.prev,
  SkipForward: BLADE_SHAPES.next,
  MicVocal: BLADE_SHAPES.lyrics,
  PictureInPicture2: BLADE_SHAPES.mini,
  HardDrive: BLADE_SHAPES.storage,
  Gauge: BLADE_SHAPES.speed,
  Compass: BLADE_SHAPES["music-explore"],
  Clapperboard: BLADE_SHAPES.videos,
  Gamepad2: BLADE_SHAPES.games,
  House: BLADE_SHAPES["music-home"],
  Library: BLADE_SHAPES["music-library"],

  FileText: file(box(7.2, 11.8, 9.6, 2, 0.6) + box(7.2, 15.9, 6.4, 2, 0.6)),
  FileUp: file(poly(...move(UP, 12, 15.3))),
  FileDown: file(poly(...move(DOWN, 12, 15.3))),
  FileX: file(poly(...move(CROSS, 12, 15.3))),
  FileQuestion: file("M8.8 13.6a3.2 3.2 0 1 1 4.2 3v.8h-2v-2.4q1.9-.2 1.9-1.4a1.1 1.1 0 0 0-2.1 0z" + disc(12, 19, 1.1)),

  FolderOpen: draw({
    back: poly([2.5, 3.6, 2], [9.2, 3.6, 0.6], [11.6, 6, 0.4], [19.4, 6, 2.2], [19.4, 8.6], [6.3, 8.6], [2.5, 14.6]),
    front: poly([7.4, 10.2, 0.6], [22.4, 10.2, 1.4], [17.7, 20.4, 1.8], [2.6, 20.4, 1.6]),
  }),
  FolderOutput: folder(poly(...move(RIGHT, 13.2, 13.9))),
  FolderSearch: draw({
    tab: clip(FOLDER, 13.87, -1),
    body: clip([[2.5, 6.2], [21.5, 6.2, 2.4], [21.5, 10.2], ...arc(16.2, 15, 7, -42, -205).slice(1), [9.6, 20.4], [2.5, 20.4, 2.6]], 16.13, 1),
    lens: disc(16.2, 15, 4.9) + disc(16.2, 15, 2.6),
    handle: poly([20.35, 17.75, 0.3], [22.6, 20, 1.2], [21.2, 21.4, 1.2], [18.95, 19.15, 0.3]),
  }),
  FolderTree: draw({
    stem: poly([2.5, 2.5, 0.6], [4.9, 2.5, 0.6], [4.9, 6.1], [8.4, 6.1], [8.4, 8.5], [4.9, 8.5], [4.9, 16.1], [8.4, 16.1], [8.4, 18.5], [2.5, 18.5, 2.2]),
    top: poly([10, 2.5, 1.2], [14.2, 2.5, 0.4], [15.7, 4, 0.3], [21.5, 4, 1.4], [21.5, 11, 1.4], [10, 11, 1.4]),
    bottom: poly([10, 13, 1.2], [14.2, 13, 0.4], [15.7, 14.5, 0.3], [21.5, 14.5, 1.4], [21.5, 21.5, 1.4], [10, 21.5, 1.4]),
  }),

  User: draw({ head: disc(12, 7.1, 4.7), torso: poly([3.2, 21.5, 1.2], [3.2, 13.4, 6], [20.8, 13.4, 6], [20.8, 21.5, 1.2]) }),
  UserCheck: person(poly(...move(CHECK, 18.9, 9.6, 0.86))),
  UserPlus: person(poly(...move(ADD, 18.7, 9.6))),
  UserX: person(poly(...move(CROSS, 18.8, 9.6, 0.92))),

  Image: picture(),
  Images: [
    ...picture(0.6, 4.7, 0.78),
    ...draw({ behind: poly([6.6, 2.6, 2.4], [21.6, 2.6, 2.4], [21.6, 16.6, 2.4], [19, 16.6], [19, 5.2, 0.8], [6.6, 5.2]) }),
  ],
  ImageOff: off([[2.5, 3.4, 3], [21.5, 3.4, 3], [21.5, 20.6, 3], [2.5, 20.6, 3]], disc(8, 7.9, 1.9)),

  Music: draw({
    left: `M7.4 6.3Q7.4 5.35 8.35 5.15L16 3.5L11.1 8.4L9.8 8.7V17.9${NOTEHEAD}Z`,
    right: `M18.85 2.88L19.9 2.66Q21 2.43 21 3.5V15.5${NOTEHEAD}V6.8L13.95 7.78Z`,
  }),
  Music2: draw({ note: "M10.55 3.4Q10.55 2.4 11.5 2.65L13.4 3.15L19.9 5.9L16.2 9.6L13.4 8.4V17a4.4 3.45 -22 1 1 -2.85 -2.94Z" }),
  AudioLines: draw({ a: level(2.5, 2.6), b: level(6.65, 6), c: level(10.8, 9.3), d: level(14.95, 5), e: level(19.1, 2.4) }),
  Radio: draw({
    dot: disc(12, 12, 2.3),
    near: sector(12, 12, [4.3, 6.3], [-45, 45]) + sector(12, 12, [4.3, 6.3], [135, 225]),
    far: sector(12, 12, [8, 10], [-45, 45]) + sector(12, 12, [8, 10], [135, 225]),
  }),
  Headphones: draw({
    band: "M2.5 13.2V12a9.5 9.5 0 0 1 19 0V13.2H18.9V12a6.9 6.9 0 0 0-13.8 0V13.2Z",
    left: poly([2.5, 14.8, 0.2], [8.2, 14.8, 1], [8.2, 21.4, 1.4], [6, 21.4, 1.4], [2.5, 19.4, 1.6]),
    right: poly([21.5, 14.8, 0.2], [15.8, 14.8, 1], [15.8, 21.4, 1.4], [18, 21.4, 1.4], [21.5, 19.4, 1.6]),
  }),
  Speaker: draw({ box: box(4.4, 2.5, 15.2, 19, 3) + disc(12, 6.5, 1.5) + disc(12, 14.4, 4.7), cone: disc(12, 14.4, 2.4) }),
  Disc3: draw({ disc: disc(12, 12, 9.6) + disc(12, 12, 2.3) + sector(12, 12, [5.6, 7.1], [-75, -15]) + sector(12, 12, [5.6, 7.1], [105, 165]) }),
  FastForward: draw({
    a: poly([2.4, 5, 1.2], [11.4, 12, 1], [2.4, 19, 1.2]),
    b: poly([12.6, 5, 1.2], [21.8, 12, 1], [12.6, 19, 1.2]),
  }),

  Film: draw({
    strip:
      box(3, 2.5, 18, 19, 2.6) +
      [5, 10.8, 16.6].map((y) => box(5, y, 2.3, 2.4, 0.4) + box(16.7, y, 2.3, 2.4, 0.4)).join("") +
      poly([15, 7.9], [15, 10.2], [9, 16.2], [9, 13.9]),
  }),
  Video: draw({ body: box(2.4, 5.4, 13, 13.2, 3), lens: poly([17, 10.3], [21.7, 6.2, 0.9], [21.7, 17.8, 0.9], [17, 13.7]) }),
  Camera: draw({
    corner: clip([[2.5, 6.4, 2], [21.5, 6.4], [21.5, 20.4], [2.5, 20.4]], 12.4, -1),
    body:
      clip([[2.5, 6.4], [7.2, 6.4], [9.2, 3.4, 0.9], [14.8, 3.4, 0.9], [16.8, 6.4, 0.6], [21.5, 6.4, 2.6], [21.5, 20.4, 2.8], [2.5, 20.4, 2.8]], 14.66, 1) +
      disc(12, 13, 4.4),
    lens: disc(12, 13, 2.2),
  }),
  Youtube: draw({
    logo:
      "M22.06 6.91a2.64 2.64 0 0 0-1.86-1.87C18.57 4.6 12 4.6 12 4.6s-6.57 0-8.2.44a2.64 2.64 0 0 0-1.86 1.87C1.5 8.56 1.5 12 1.5 12s0 3.44.44 5.09a2.64 2.64 0 0 0 1.86 1.87c1.63.44 8.2.44 8.2.44s6.57 0 8.2-.44a2.64 2.64 0 0 0 1.86-1.87c.44-1.65.44-5.09.44-5.09s0-3.44-.44-5.09zM9.85 15.12V8.88L15.34 12z",
  }),
  Monitor: draw({
    screen: slice([[2.5, 3.2, 2.4], [21.5, 3.2, 2.4], [21.5, 16.2, 2.4], [2.5, 16.2, 2.4]], 28.4).join(""),
    stand: poly([9.6, 17.8], [14.4, 17.8], [15.4, 19.2, 0.3], [17.2, 21.4, 0.6], [6.8, 21.4, 0.6], [8.6, 19.2, 0.3]),
  }),
  Keyboard: draw({
    plate: box(2.2, 5.2, 19.6, 13.6, 2.8) + [5, 8.95, 12.9, 16.85].map((x) => box(x, 8.2, 2.15, 2.2, 0.4)).join("") + box(7.2, 13.4, 9.6, 2.2, 0.6),
  }),
  Terminal: draw({
    plate:
      box(2.5, 3.4, 19, 17.2, 3) +
      poly([6.1, 9, 0.4], [7.6, 7.5, 0.4], [12.1, 12, 0.5], [7.6, 16.5, 0.4], [6.1, 15, 0.4], [9.1, 12]) +
      box(12.6, 14.5, 5.6, 2.1, 0.5),
  }),
  Bluetooth: draw({
    rune:
      poly([10.8, 1.9, 0.5], [13.1, 1.9, 0.5], [18.4, 7.2, 0.9], [13.6, 12], [18.4, 16.8, 0.9], [13.1, 22.1, 0.5], [10.8, 22.1, 0.5], [10.8, 14.8], [7, 18.6, 0.5], [5.4, 17, 0.5], [10.4, 12], [5.4, 7, 0.5], [7, 5.4, 0.5], [10.8, 9.2]) +
      poly([13.1, 5.2], [15.1, 7.2], [13.1, 9.2]) +
      poly([13.1, 14.8], [15.1, 16.8], [13.1, 18.8]),
  }),
  Cable: draw({
    "plug-a": poly(...PLUG),
    wire: "M4.1 12.6H6.7V17a2 2 0 0 0 4 0V7a4.6 4.6 0 0 1 9.2 0V11.4H17.3V7a2 2 0 0 0-4 0V17a4.6 4.6 0 0 1-9.2 0Z",
    "plug-b": turned(PLUG),
  }),
  ScanText: draw({
    corners: poly(...SCAN_CUT) + poly(...SCAN) + turned(SCAN_CUT) + turned(SCAN),
    text: box(7, 7.4, 10, 2.1, 0.6) + box(7, 11, 10, 2.1, 0.6) + box(7, 14.6, 6, 2.1, 0.6),
  }),
  ScrollText: draw({
    sheet:
      poly([4, 2.5, 2.6], [17.8, 2.5, 2.6], [17.8, 14.6], [10.4, 14.6, 0.8], [10.4, 21.5], [4, 21.5, 2.6]) +
      box(7, 6, 7.8, 2, 0.6) +
      box(7, 10, 5, 2, 0.6),
    roll: poly([12, 16.2], [21.6, 16.2, 0.4], [21.6, 21.5, 2.6], [12, 21.5]),
  }),
  BookOpen: draw({ left: LEAF, right: mirror(LEAF) }),
  MessageSquare: draw({ bubble: poly([2.5, 3.4, 3.4], [21.5, 3.4, 3.4], [21.5, 17.2, 3.4], [11.8, 17.2], [6.8, 22.2, 0.6], [6.8, 17.2], [2.5, 17.2, 3.4]) }),

  CloudDownload: draw({ cloud: poly(...cloud(1.2)) + poly(...move(DOWN, 12, 12.8)) }),
  CloudOff: off(cloud(1.2)),
  WifiOff: draw({
    far: slice(signal(12.6, 15.8), 24, 6.4).join(""),
    near: slice(signal(6.6, 9.8), 24, 6.4).join(""),
    dot: disc(12, 19.6, 2.4),
    bar: OFF_BAR,
  }),

  Eraser: draw({
    sleeve: poly(...lean([-4.4, -9.4, 1.8], [4.4, -9.4, 1.8], [4.4, 1], [-4.4, 1])),
    rubber: poly(...lean([-4.4, 2.6], [4.4, 2.6], [4.4, 7.6, 2.4], [-4.4, 7.6, 2.4])),
    dust: box(2.5, 19.3, 8.2, 2.2, 0.7),
  }),
  Highlighter: draw({
    barrel: poly(...lean([-1.6, -3.6, 0.4], [10.6, -3.6, 1.8], [10.6, 3.6, 1.8], [-1.6, 3.6, 0.4])),
    tip: poly(...lean([-3.2, -3, 0.4], [-3.2, 3, 0.4], [-7.4, 1.9, 0.4], [-10.2, 1.9, 0.4], [-7.4, -1.9, 0.4])),
    ink: box(11.4, 19.3, 10.1, 2.3, 0.7),
  }),
  Paintbrush: draw({
    handle: poly(...lean([-0.2, -2.9, 0.4], [11.6, -2.1, 2], [11.6, 2.1, 2], [-0.2, 2.9, 0.4])),
    bristles: poly(...lean([-1.8, -3.5, 0.4], [-1.8, 3.5, 0.4], [-7.6, 4.6, 3.4], [-12.4, 1.4, 0.4], [-9.2, -2.6, 2.4])),
  }),
  Pipette: draw({
    bulb: poly(...lean([1.4, -5, 1], [3.8, -5, 1], [3.8, -2.7], [11.8, -2.7, 2.7], [11.8, 2.7, 2.7], [3.8, 2.7], [3.8, 5, 1], [1.4, 5, 1])),
    glass: poly(...lean([-0.2, -2.6], [-0.2, 2.6], [-8.6, 2.6, 1.4], [-12.6, 0, 0.8], [-8.6, -2.6, 1.4])),
  }),
  WandSparkles: draw({
    stick: poly(...lean([-12.4, -1.7, 1.2], [-0.6, -1.7], [-0.6, 1.7], [-12.4, 1.7, 1.2])),
    tip: poly(...lean([1, -1.7], [4.4, -1.7, 1.2], [4.4, 1.7, 1.2], [1, 1.7])),
    glints: glint(7.2, 6.4, 4) + glint(18.6, 16.6, 3.2) + glint(19.3, 4.6, 2.6),
  }),
  Sparkles: draw({ big: glint(10.2, 13, 8.4), small: glint(18.8, 5.4, 3.2), dot: disc(19.4, 18.9, 1.5) }),
  Wrench: draw({
    tool: poly(...lean([-12.2, -2.3, 2.2], [0.2, -2.3, 1.6], [2.6, -5.7, 2.6], [10.8, -5.7, 1.4], [11.4, -2.1, 0.7], [6.4, -2.1, 0.8], [6.4, 2.1, 0.8], [11.4, 2.1, 0.7], [10.8, 5.7, 1.4], [2.6, 5.7, 2.6], [0.2, 2.3, 1.6], [-12.2, 2.3, 2.2])),
  }),
  Palette: draw({
    board:
      "M12 2.5C6.6 2.5 2.4 6.7 2.4 12C2.4 17.3 6.6 21.5 12 21.5C13.7 21.5 14.7 20.4 14.7 19C14.7 17.4 13.6 17 13.6 15.8C13.6 14.6 14.5 13.9 15.8 13.9L18 13.9C20.2 13.9 21.6 12.6 21.6 10.6C21.6 6 17.3 2.5 12 2.5Z" +
      disc(6.7, 12.6, 1.5) + disc(8.4, 7.8, 1.5) + disc(13.1, 6.1, 1.5) + disc(17.4, 9, 1.5),
  }),
  Shapes: draw({ triangle: poly([12, 2.2, 1], [17.4, 11, 1], [6.6, 11, 1]), square: box(2.6, 13, 8.4, 8.4, 1.4), circle: disc(17.2, 17.2, 4.4) }),

  Bot: draw({
    head: box(4.4, 7.6, 15.2, 13.2, 3.4) + disc(8.8, 12.7, 1.6) + disc(15.2, 12.7, 1.6) + poly([9.9, 16.3], [15.1, 16.3, 0.4], [14.1, 18], [8.9, 18, 0.4]),
    ears: box(1.6, 11.4, 1.7, 5.6, 0.7) + box(20.7, 11.4, 1.7, 5.6, 0.7),
    antenna: disc(12, 4, 1.9),
  }),
  Brain: draw({
    left: LOBE + sector(8.3, 7.4, [1.7, 3.2], [15, 140]) + sector(7.6, 16.4, [1.7, 3.2], [205, 340]),
    right: mirror(LOBE) + sector(15.7, 7.4, [1.7, 3.2], [40, 165]) + sector(16.4, 16.4, [1.7, 3.2], [200, 335]),
  }),
  Coffee: draw({
    cup: poly([3, 9.4, 0.5], [16.4, 9.4, 0.5], [16.4, 21.4, 4.6], [3, 21.4, 4.6]),
    handle: "M18 10.6H18.6a3.9 3.9 0 0 1 0 7.8H17.6L18 16.2H18.6a1.7 1.7 0 0 0 0-3.4H18Z",
    steam: poly([6.6, 5.4], [9.2, 2.6], [9.2, 5], [6.6, 7.8]) + poly([11, 5.4], [13.6, 2.6], [13.6, 5], [11, 7.8]),
  }),
  Flag: draw({ pole: box(3.2, 2.5, 2.5, 19, 1.2), cloth: poly(...CLOTH) }),
  FlagOff: draw({
    pole: clip([[3.2, 2.5, 1.2], [5.7, 2.5, 1.2], [5.7, 21.5], [3.2, 21.5]], 24 - OFF_GAP / 2, -1),
    cloth: slice(CLOTH, 24, OFF_GAP).join(""),
    bar: OFF_BAR,
  }),
  Ghost: draw({
    body:
      "M4 11C4 6 7.5 2.5 12 2.5C16.5 2.5 20 6 20 11V20.8Q20 21.8 19.2 21.1L17.3 19.2L14.7 21.8L12 19.2L9.3 21.8L6.7 19.2L4.8 21.1Q4 21.8 4 20.8Z" +
      disc(9.1, 10.4, 1.7) + disc(14.9, 10.4, 1.7),
  }),
  Globe: draw({ north: hemisphere(11.2, 1), south: hemisphere(12.8, 0) }),
  Moon: draw({ moon: "M20.9 14.6A9.6 9.6 0 1 1 9.4 3.1Q10.6 2.8 10.1 4A7.6 7.6 0 0 0 20 13.9Q21.2 13.4 20.9 14.6Z" }),
  Star: draw({ star: poly(...spikes(5, 12.8, [10.4, 5.1], [1.3, 0.4])) }),
  Tag: draw({ top: clip(TAG, 18.4, -1) + disc(7.2, 7.2, 1.7), body: clip(TAG, 20.66, 1) }),
  Trophy: draw({
    cup: slice([[7, 2.5, 0.8], [17, 2.5, 0.8], [17, 10, 3.4], [13.4, 14.4, 1], [13.4, 17], [10.6, 17], [10.6, 14.4, 1], [7, 10, 3.4]], 19).join(""),
    handles: "M5.4 4.4V6.6H4.6Q4.6 9.4 6 10.4V12.8Q2.4 11.2 2.4 5.6 2.4 4.4 3.6 4.4ZM18.6 4.4V6.6H19.4Q19.4 9.4 18 10.4V12.8Q21.6 11.2 21.6 5.6 21.6 4.4 20.4 4.4Z",
    base: poly([7.4, 18.6, 0.8], [16.6, 18.6, 0.8], [17.6, 21.5, 0.6], [6.4, 21.5, 0.6]),
  }),
  Waves: draw({ a: wave(6.2), b: wave(12), c: wave(17.8) }),
  MapPin: draw({ pin: "M12 22C6.6 17.6 3.8 13.9 3.8 10.2C3.8 5.6 7.4 2.2 12 2.2C16.6 2.2 20.2 5.6 20.2 10.2C20.2 13.9 17.4 17.6 12 22Z" + disc(12, 10.1, 3.1) }),
  BadgeDollarSign: draw({ seal: poly(...spikes(10, 12, [10.4, 8.2], [1.5, 1.5])) + DOLLAR }),
  Megaphone: draw({
    grip: poly([2.4, 7.8, 2], [7.4, 7.8], [7.4, 15], [2.4, 15, 2]),
    horn: poly([9, 7.8], [17.4, 3, 0.8], [17.4, 19.8, 0.8], [9, 15]),
    handle: poly([4, 16.6], [7.8, 16.6], [9.2, 21.4, 0.8], [5.4, 21.4, 0.8]),
    sound: sector(16.4, 11.4, [2.8, 5], [-50, 50]),
  }),
  Vote: draw({
    paper: poly([5.6, 2.5, 1.6], [18.4, 2.5, 1.6], [18.4, 12.4], [5.6, 12.4]) + poly(...move(CHECK, 12, 7.3, 0.92)),
    box: poly([2.5, 11.4, 1.4], [4, 11.4], [4, 14], [20, 14], [20, 11.4], [21.5, 11.4, 1.4], [21.5, 21.5, 2.6], [2.5, 21.5, 2.6]),
  }),
  ThumbsUp: draw({ cuff: poly(...CUFF), hand: poly(...THUMB) }),
  ThumbsDown: draw({ cuff: turned(CUFF), hand: turned(THUMB) }),
  Speech: draw({
    head: "M9 2.5C5.2 2.5 2.4 5.3 2.4 9C2.4 11.6 3.4 13.2 4.4 14.6V20.7Q4.4 21.5 5.2 21.5H10.2Q11 21.5 11 20.7V18.6H12.6C14 18.6 14.7 17.8 14.7 16.6V14.2L16 13.6Q16.4 13.3 16.2 12.8L15 9.8C15 5.5 12.6 2.5 9 2.5Z",
    near: sector(13, 14.6, [4.6, 6.4], [-38, 38]),
  }),
  Bug: draw({
    head: "M7.6 7.4A4.4 4.4 0 0 1 16.4 7.4Z",
    shell: slice([[6, 9, 0.4], [18, 9, 0.4], ...arc(12, 15.4, 6, 0, 180)], 26).join(""),
    legs:
      poly([2.2, 7.4, 0.5], [4, 6.2, 0.5], [6, 9], [4.9, 10.6]) + poly([19.1, 10.6], [18, 9], [20, 6.2, 0.5], [21.8, 7.4, 0.5]) +
      box(1.6, 13.2, 3, 2.2, 0.6) + box(19.4, 13.2, 3, 2.2, 0.6) +
      poly([4.9, 17.6], [6, 19.2], [4, 22, 0.5], [2.2, 20.8, 0.5]) + poly([18, 19.2], [19.1, 17.6], [21.8, 20.8, 0.5], [20, 22, 0.5]),
  }),
  HeartPulse: draw({
    heart:
      BLADE_SHAPES.heart[0].d +
      poly([4.6, 10.4, 0.5], [8.3, 10.4], [10.2, 6.8, 0.5], [13.4, 12.4], [14.5, 10.4], [19.4, 10.4, 0.5], [19.4, 12.2, 0.5], [15.6, 12.2], [13.4, 16.2, 0.5], [10.2, 10.6], [9.4, 12.2], [4.6, 12.2, 0.5]),
  }),
  LifeBuoy: draw({
    pads: [0, 90, 180, 270].map((a) => sector(12, 12, [4, 9.8], [a - 26, a + 26])).join(""),
    rope: [45, 135, 225, 315].map((a) => sector(12, 12, [5, 8.8], [a - 11, a + 11])).join(""),
  }),
  PackageCheck: draw({
    lid: slice([[5, 3, 1.4], [19, 3, 1.4], [21.5, 8.2, 0.4], [2.5, 8.2, 0.4]], 17.6).join(""),
    box: poly([2.5, 9.8, 0.2], [21.5, 9.8, 0.2], [21.5, 21.4, 2.8], [2.5, 21.4, 2.8]) + poly(...move(CHECK, 12, 15.4)),
  }),
} satisfies Record<string, BladePart[]>;
