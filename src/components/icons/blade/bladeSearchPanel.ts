/** Frames for the search field that grows out of its icon and for the sidebar toggle. */
import { blend, clamp, inOut, mix, outC, plate, round, seg, shift, type Pt } from "./bladeMotion";

const roundedRect = (x0: number, y0: number, x1: number, y1: number, r: number) =>
  `M${x0 + r} ${y0}H${x1 - r}A${r} ${r} 0 0 1 ${x1} ${y0 + r}V${y1 - r}A${r} ${r} 0 0 1 ${x1 - r} ${y1}` +
  `H${x0 + r}A${r} ${r} 0 0 1 ${x0} ${y1 - r}V${y0 + r}A${r} ${r} 0 0 1 ${x0 + r} ${y0}Z`;

/** Where the field's text starts (`pl-3`), so the drawn caret hands over to the real one. */
const TEXT_X = 12;
const CARET_H = 16;
const RIM = 1.5;

type SearchBox = {
  /** The open field, in px. */
  width: number;
  height: number;
  radius: number;
  /** The closed icon's size, and the left edge of the square button that holds it. */
  size: number;
  left: number;
};

/** p: 0 the magnifier, 1 the field's outline with the handle stood up as its caret. */
export function drawSearch(p: number, { width, height, radius, size, left }: SearchBox) {
  const q = clamp(p);
  // The prototype's closed icon is 72 units across.
  const k = size / 72;
  const ox = left + (height - size) / 2;
  const oy = (height - size) / 2;
  const x0 = mix(ox + 6.9 * k, 0, p);
  const x1 = mix(ox + 56.1 * k, width, p);
  const h = mix(24.6 * k, height / 2, q) - (4 * height * Math.sin(Math.PI * q)) / 52;
  const cy = mix(oy + 31.5 * k, height / 2, q);
  const t = mix(8.7 * k, RIM, outC(q));
  const r = Math.max(0, Math.min(mix(h, radius, q), h, (x1 - x0) / 2));
  const outer = roundedRect(x0, cy - h, x1, cy + h, r);
  const inner = roundedRect(x0 + t, cy - h + t, x1 - t, cy + h - t, Math.max(0, r - t));
  const handle: Pt[] = [[55.71, 48.09, 1.2], [68.01, 60.39, 5.1], [60.39, 68.01, 5.1], [48.09, 55.71, 1.2]];
  const caret: Pt[] = [
    [TEXT_X + 0.5, (height - CARET_H) / 2, 0.7],
    [TEXT_X + 0.5, (height + CARET_H) / 2, 0.7],
    [TEXT_X - 1, (height + CARET_H) / 2, 0.7],
    [TEXT_X - 1, (height - CARET_H) / 2, 0.7],
  ];
  const icon = shift(handle.map(([x, y, rad = 0]): Pt => [x * k, y * k, rad * k]), ox, oy);
  return {
    x0,
    x1,
    fill: outer,
    rim: outer + inner,
    // From a right-hand icon the caret rides with the ring's far edge, or it would arrive first.
    caret: plate([round(blend(icon, shift(caret, left * (1 - p), 0), inOut(seg(p, 0.05, 0.9))))]),
  };
}

export const CHEVRON: Pt[] = [[13.9, 7.4, 0.5], [18.5, 12, 0.6], [13.9, 16.6, 0.5], [12.4, 15.1, 0.5], [15.5, 12], [12.4, 8.9, 0.5]];
export const CHEVRON_BACK: Pt[] = [[18.1, 8.9, 0.5], [15, 12], [18.1, 15.1, 0.5], [16.6, 16.6, 0.5], [12, 12, 0.6], [16.6, 7.4, 0.5]];

/** p: 0 sidebar hidden, 1 shown. v: speed, which carries the strip along with the real sidebar. */
export function drawPanel(p: number, v: number): string {
  const q = clamp(v * 0.42, -3, 2.6);
  const x = 7.4 + q;
  return plate(
    [
      round([[2.5, 4, 2.8], [x, 4], [x, 16 - x], [2.5, 13.5]]),
      round([[x, 18.3 - x], [x, 20], [2.5, 20, 2.8], [2.5, 15.8]]),
      round([[9.2 + q, 4], [21.5, 4, 2.8], [21.5, 20, 2.8], [9.2 + q, 20]]),
    ],
    [round(shift(blend(CHEVRON, CHEVRON_BACK, p), q * 0.5, 0))],
  );
}
