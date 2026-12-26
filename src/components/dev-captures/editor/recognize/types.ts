export type Pt = { x: number; y: number };

/** Matches the editor's InkPoint tuple, so pen marks feed in without a copy. */
type StrokePoint = readonly [x: number, y: number, ...rest: number[]];
export type Stroke = readonly StrokePoint[];

/** Resampled points packed as x0, y0, x1, y1, ... */
export type Pts = Float64Array;

/** confidence: 0 at the acceptance threshold, 1 for a perfect fit. */
export type Shape =
  | { kind: "circle"; cx: number; cy: number; r: number; confidence: number }
  | { kind: "ellipse"; cx: number; cy: number; rx: number; ry: number; confidence: number }
  | { kind: "rect"; x: number; y: number; w: number; h: number; confidence: number }
  | { kind: "line"; from: Pt; to: Pt; confidence: number }
  | {
      kind: "arrow";
      from: Pt;
      to: Pt;
      /** Quadratic control point; absent when the shaft is straight. */
      bend?: Pt;
      headLen: number;
      /** Built from the previous stroke (shaft) plus this one (head); both get replaced. */
      mergesPrev?: true;
      confidence: number;
    };
