// Sources and first values: plan bug-screenshots-redo.md section 6. Tune only together with fixtures/.
export const MIN_LEN_SCREEN = 25;
/** Share of MIN_LEN_SCREEN a head stroke needs when it may merge with the previous shaft. */
export const HEAD_MIN_SCALE = 0.4;
export const RESAMPLE_N = 64;
export const CLOSED_GAP = 0.15;
/** Overshoot past the closing point, as a share of the loop, before it reads as a spiral. */
export const MAX_OVERSHOOT = 0.35;
/** How far an overshoot may stray from the loop it retraces, / bbox diagonal. */
export const OVERSHOOT_DEV = 0.08;
export const STRAIGHT_CHORD = 0.95;
export const STRAIGHT_DEV = 0.06;
export const HV_SNAP_DEG = 5;
export const ELLIPSE_ERR = 0.12;
/** Spec says 0.9; wobble alone pulls a drawn circle's minor/major ratio to about 0.88. */
export const CIRCLE_RATIO = 0.85;
export const ELLIPSE_MAX_TILT_DEG = 20;
export const RECT_SIDE_CHORD = 0.93;
export const RECT_ANGLE_TOL_DEG = 20;
export const RECT_AXIS_TOL_DEG = 8;
export const HEAD_MAX_FRAC = 0.4;
/** Spec says 0.35, but a retraced V head (out, back, out) is up to half the stroke. */
export const HEAD_ZONE = 0.5;
/** Upper end stays at 60: an underline's end flick turned 115 degrees sits at 65 and has the same shape. */
export const HEAD_ANGLE: readonly [number, number] = [10, 60];
/**
 * Leg angle off the shaft for a head drawn as its own stroke. Wider than HEAD_ANGLE: a mouse flick lands
 * 55 to 62 degrees, and two legs on both sides at the shaft tip right after the shaft read as nothing else.
 */
export const STROKE_HEAD_MAX_DEG = 65;
export const CURVE_MAX_BEND = 0.6;
/** Bow / chord under which a shaft draws straight. */
export const SHAFT_STRAIGHT_BOW = 0.06;
/** Mean distance of the shaft from its fitted curve, / chord. */
export const SHAFT_FIT_ERR = 0.04;
/** Largest distance from the fitted curve, / chord; catches a loop or kink the mean hides. */
export const SHAFT_MAX_ERR = 0.06;
