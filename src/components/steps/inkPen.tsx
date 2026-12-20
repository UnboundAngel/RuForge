import "./inkSteps.css";

/** Gap kept clear above and below the thread so it reads as a pen line between marks, not a stroke through them. */
const CHECK_CLEAR = 11;

/**
 * The pen line from a finished step's check down to the next step's mark. `ringClear` is how far the next mark reaches
 * up from its row's middle (the ring round the current number is bigger than a plain number).
 */
export function InkThread({ x, top, row, ringClear = CHECK_CLEAR, still }: {
  x: number;
  top: number;
  row: number;
  ringClear?: number;
  still: boolean;
}) {
  const h = row - CHECK_CLEAR - ringClear;
  if (h <= 4) return null;
  const d = `M6 0 C 8.5 ${(h * 0.3).toFixed(1)}, 3.5 ${(h * 0.62).toFixed(1)}, 6.4 ${h}`;
  return (
    <svg
      className="rf-ink-thread"
      data-still={still || undefined}
      width={12}
      height={h}
      viewBox={`0 0 12 ${h}`}
      style={{ left: x - 6, top: top + row / 2 + CHECK_CLEAR }}
      aria-hidden
    >
      <path d={d} pathLength={1} />
    </svg>
  );
}
