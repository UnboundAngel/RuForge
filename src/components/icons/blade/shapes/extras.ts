import { BLADE_SHAPES, box, disc, poly, turnArrow, turned, type BladePart, type Point } from "../bladeShapes";
import { ACTION_SHAPES } from "./actions";
import { ADD, CHECK, CUFF, DOWN, THUMB, cloud, draw, folder, glint, lean, move } from "./objects";

/** The outline pulled in by `t`, so it can sit inside its own shape as the hole of a line version. */
function inset(pts: Point[], t: number): Point[] {
  const edges = pts.map(([x, y], i) => {
    const [nx, ny] = pts[(i + 1) % pts.length];
    const len = Math.hypot(nx - x, ny - y);
    const [ux, uy] = [(nx - x) / len, (ny - y) / len];
    return { x: x - uy * t, y: y + ux * t, ux, uy };
  });
  return edges.map((b, i): Point => {
    const a = edges[(i + edges.length - 1) % edges.length];
    const k = ((b.x - a.x) * b.uy - (b.y - a.y) * b.ux) / (a.ux * b.uy - a.uy * b.ux);
    return [a.x + a.ux * k, a.y + a.uy * k, Math.max((pts[i][2] ?? 0) - t, 0.3)];
  });
}

const STICK: Point[] = [[-11.6, -4.6, 2.8], [2.6, -4.6, 0.6], [2.6, 4.6, 0.6], [-11.6, 4.6, 2.8]];
const CONTACTS = poly(...lean([6.4, -1.9], [8.2, -1.9], [8.2, -0.5], [6.4, -0.5])) + poly(...lean([6.4, 0.5], [8.2, 0.5], [8.2, 1.9], [6.4, 1.9]));
const SHELL = poly(...lean([4.2, -3.4], [10.8, -3.4, 0.7], [10.8, 3.4, 0.7], [4.2, 3.4]));

const TEN =
  poly([7.5, 11.6, 0.2], [9.2, 10.1, 0.3], [10.6, 10.1, 0.3], [10.6, 16.5, 0.3], [8.7, 16.5, 0.3], [8.7, 12.5], [7.5, 13.2, 0.2]) +
  box(11.7, 10.1, 5.1, 6.4, 2.3) +
  box(13.5, 11.8, 1.5, 3, 0.75);

const HAND_HOLE = inset(THUMB, 2);
const CLOUD = cloud(1.2);

const stripe = (from: number) =>
  poly([21.5, from - 21.5, 0.5], [21.5, from - 18.3, 0.5], [from - 18.3, 21.5, 0.5], [from - 21.5, 21.5, 0.5]);

export const EXTRA_SHAPES = {
  Crossfade: draw({
    out: "M10.12 5.62A6.5 6.5 0 1 0 10.12 18.38A8.1 8.1 0 0 1 10.12 5.62Z",
    in: disc(15.1, 12, 6.5),
  }),
  ZoomIn: [...BLADE_SHAPES.search, ...draw({ plus: poly(...move(ADD, 10.5, 10.5, 0.86)) })],
  Usb: draw({ stick: poly(...lean(...STICK)), shell: SHELL + CONTACTS }),
  UsbLine: draw({
    stick: poly(...lean(...STICK)) + poly(...lean(...inset(STICK, 2.1))),
    shell: SHELL + poly(...lean([4.2, -1.5], [8.8, -1.5, 0.3], [8.8, 1.5, 0.3], [4.2, 1.5])),
  }),
  FolderCheck: folder(poly(...move(CHECK, 13.2, 13.9))),
  UpdateReady: draw({ ring: turnArrow(1), spark: glint(12, 14, 4.3) }),
  WarningPlaylist: draw({
    a: poly([2.5, 3.4, 1.1], [19.6, 3.4, 0.4], [16.8, 6.2, 0.2], [2.5, 6.2, 1.1]),
    b: poly([2.5, 9.4, 1.1], [13.2, 9.4, 0.4], [11.6, 12.2, 0.2], [2.5, 12.2, 1.1]),
    c: poly([2.5, 15.4, 1.1], [9.8, 15.4, 0.4], [8.2, 18.2, 0.2], [2.5, 18.2, 1.1]),
    warning:
      poly([16.4, 8, 1.7], [23.4, 21.4, 1.7], [9.4, 21.4, 1.7]) + poly([15.4, 12.4, 0.4], [17.4, 12.4, 0.4], [17.1, 16.6, 0.4], [15.7, 16.6, 0.4]) + disc(16.4, 18.7, 1.1),
  }),
  ResizeGrip: draw({ long: stripe(24.6), mid: stripe(31), corner: poly([21.5, 16.1, 0.5], [21.5, 21.5, 1], [16.1, 21.5, 0.5]) }),
  Replay10: draw({ ring: turnArrow(-1), count: TEN }),
  Forward10: draw({ ring: turnArrow(1), count: TEN }),
  PinLine: draw({
    pin: ACTION_SHAPES.Pin[0].d + poly(...lean([6.8, -1.7, 0.3], [6.8, 1.7, 0.3], [0, 1.7], [-3, 4.7, 0.3], [-3, -4.7, 0.3], [0, -1.7])),
  }),
  ThumbsUpLine: draw({ cuff: poly(...CUFF), hand: poly(...THUMB) + poly(...HAND_HOLE) }),
  ThumbsDownLine: draw({ cuff: turned(CUFF), hand: turned(THUMB) + turned(HAND_HOLE) }),
  CloudDownloadLine: draw({ cloud: poly(...CLOUD) + poly(...inset(CLOUD, 2)), arrow: poly(...move(DOWN, 12, 12.6, 0.84)) }),
  CircleArrowDown: draw({ face: disc(12, 12, 9.7) + poly(...move(DOWN, 12, 12.1, 1.3)) }),
  CircleArrowDownLine: draw({ ring: ACTION_SHAPES.Circle[0].d, arrow: poly(...move(DOWN, 12, 12.1, 0.98)) }),
} satisfies Record<string, BladePart[]>;
