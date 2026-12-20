import type { CSSProperties } from "react";

/** The Windows arrow, for art that fakes a mouse: black fill, thin white outline, soft shadow. The tip is the box's top-left. */
export function FakeCursor({ height = 20, className = "", style }: { height?: number; className?: string; style?: CSSProperties }) {
  return (
    <svg
      viewBox="0 0 13 20"
      width={(height * 13) / 20}
      height={height}
      aria-hidden
      className={`pointer-events-none [filter:drop-shadow(0_1px_2px_rgb(0_0_0/0.45))] ${className}`}
      style={style}
    >
      <path
        d="M1 1v15.2l3.6-3.4 2.5 5.6 2.5-1.1-2.5-5.5h5L1 1Z"
        fill="#000"
        stroke="#fff"
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
    </svg>
  );
}
