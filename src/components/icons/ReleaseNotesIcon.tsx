import type { CSSProperties } from "react";

/** A notes page with a filled corner tab: "what changed", without the generic spark. */
export function ReleaseNotesIcon({ size = 16, className, style }: { size?: number; className?: string; style?: CSSProperties }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      aria-hidden
    >
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" fill="currentColor" />
      <path d="M9 12.5h6" />
      <path d="M9 16.5h4" />
    </svg>
  );
}
