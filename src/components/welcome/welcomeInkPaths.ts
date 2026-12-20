/**
 * Geometry for the welcome's pen: "welcome" as one monoline stroke, and the path it keeps writing.
 * Everything lives in a 1280 x 800 stage; the word is drawn at half size and placed with WORD_BOX.
 */

type Pt = readonly [number, number];

/** Baseline y 100, x-height y 56, ascender y 0. */
const WELCOME: readonly Pt[] = [
  // w: narrow tops, round bottoms, then a soft bridge into the e
  [-4, 94], [6, 80], [12, 66], [16, 57], [18, 62],
  [20, 80], [24, 95], [30, 99], [36, 93], [39, 78], [41, 64], [42, 57], [43, 64],
  [45, 82], [50, 96], [57, 99], [63, 93], [66, 79], [67, 66], [68, 57], [71, 62], [77, 66], [84, 68], [90, 68],
  // e
  [96, 64], [99, 58], [96, 53], [89, 53], [83, 60], [81, 76], [85, 92], [95, 99], [107, 97], [118, 88],
  // l
  [126, 70], [132, 46], [137, 22], [136, 8], [130, 3], [125, 10], [122, 34], [121, 60], [122, 84], [128, 97], [139, 100], [151, 93],
  // c: rises along its own left side so the stroke merges instead of crossing, then curls over the top
  [156, 86], [158, 76], [162, 66], [170, 59], [179, 56], [185, 57], [186, 61], [181, 62], [173, 59], [164, 62], [159, 72], [158, 86], [164, 96], [174, 100], [186, 97], [196, 89],
  // o: closes at the top and rolls straight into the m's first arch
  [201, 74], [210, 61], [221, 57], [228, 64], [227, 82], [219, 95], [207, 99], [199, 91], [199, 75], [206, 63], [217, 57], [229, 57], [238, 59], [243, 66], [244, 80], [243, 99],
  // m
  [245, 82], [250, 66], [258, 58], [265, 60], [269, 70], [270, 84], [270, 99],
  [272, 82], [277, 66], [285, 58], [292, 60], [296, 70], [297, 84], [299, 95], [307, 99], [318, 95], [328, 88],
  // e, and the tail the pen keeps writing with
  [338, 80], [346, 72], [348, 63], [343, 56], [333, 57], [326, 67], [325, 83], [331, 95], [343, 100], [356, 98], [366, 88],
];

export const WORD_BOX = { x: 296, y: 84, scale: 2 } as const;

/** Where the nib rests before it starts writing: the word's first point. */
export const PEN_START = `translate(${WORD_BOX.x + WELCOME[0][0] * WORD_BOX.scale} ${WORD_BOX.y + WELCOME[0][1] * WORD_BOX.scale})`;

/** Stage positions of the three quest stops. */
export const STOPS: readonly Pt[] = [[214, 440], [640, 452], [1066, 440]];

/** Left edge of each quest: under its stop, the last one leans left so it stays inside the stage. */
export const QUEST_LEFT = [180, 606, 662] as const;
/** Low enough that the path's loops (down to y 500) never run under a panel. */
export const QUEST_TOP = 532;

/** The underline off the last e, then stop 1 to 2 and stop 2 to 3, each with one loop like a joined letter. */
export const TRACK = [
  "M1028 260 C1084 242 1094 300 1036 318 C950 350 560 318 330 340 C240 350 200 390 214 440",
  "M214 440 C260 500 340 496 390 460 C430 432 462 410 474 432 C486 456 446 480 432 456 C418 432 470 392 520 416 C566 438 600 460 640 452",
  "M640 452 C690 442 720 410 770 414 C820 418 812 480 788 476 C766 472 778 426 830 424 C900 422 960 500 1020 488 C1046 483 1060 464 1066 440",
] as const;

const reflect = (a: Pt, b: Pt): Pt => [2 * a[0] - b[0], 2 * a[1] - b[1]];

/** Centripetal catmull-rom: smooth through every point without the cusps and stray loops uneven spacing gives. */
function throughPoints(pts: readonly Pt[]): string {
  const n = pts.length;
  const at = (i: number): Pt => (i < 0 ? reflect(pts[0], pts[1]) : i >= n ? reflect(pts[n - 1], pts[n - 2]) : pts[i]);
  const knot = (a: Pt, b: Pt) => Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])) || 1e-4;
  const f = (v: number) => v.toFixed(2);
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const [d1, d2, d3] = [knot(p0, p1), knot(p1, p2), knot(p2, p3)];
    const c1 = [0, 1].map((k) => (d1 * d1 * p2[k] - d2 * d2 * p0[k] + (2 * d1 * d1 + 3 * d1 * d2 + d2 * d2) * p1[k]) / (3 * d1 * (d1 + d2)));
    const c2 = [0, 1].map((k) => (d3 * d3 * p1[k] - d2 * d2 * p3[k] + (2 * d3 * d3 + 3 * d3 * d2 + d2 * d2) * p2[k]) / (3 * d3 * (d3 + d2)));
    d += ` C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${p2[0]} ${p2[1]}`;
  }
  return d;
}

/** Gaussian pass over a finely sampled line: every turn relaxes into an even bend, the ends stay put. */
function relax(pts: Pt[], sigma: number): Pt[] {
  const r = Math.ceil(sigma * 3);
  const w = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  return pts.map((p, i) => {
    if (i < 2 || i > pts.length - 3) return p;
    let x = 0;
    let y = 0;
    let sum = 0;
    for (let k = -r; k <= r; k++) {
      const q = pts[Math.max(0, Math.min(pts.length - 1, i + k))];
      x += q[0] * w[k + r];
      y += q[1] * w[k + r];
      sum += w[k + r];
    }
    return [x / sum, y / sum];
  });
}

let wordPath: string | null = null;

/** The word's path in word units. Measured through a detached SVG path once, then cached. */
export function welcomeWordPath(): string {
  if (wordPath) return wordPath;
  const probe = document.createElementNS("http://www.w3.org/2000/svg", "path");
  probe.setAttribute("d", throughPoints(WELCOME));
  const length = probe.getTotalLength();
  const samples: Pt[] = [];
  for (let l = 0; l <= length; l += 0.6) {
    const q = probe.getPointAtLength(l);
    samples.push([q.x, q.y]);
  }
  wordPath = "M" + relax(samples, 3.2).map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(" L");
  return wordPath;
}
