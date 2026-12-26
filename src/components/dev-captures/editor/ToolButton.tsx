import type { MouseEvent, ReactNode } from "react";

type Props = {
  label: string;
  /** Second sentence of the tooltip, for tools whose name alone does not say what they do. */
  description?: string;
  /** Keycap text; hidden while disabled. */
  shortcut?: string;
  /** Set for toggles (tools): paints the pressed state. */
  pressed?: boolean;
  /** Set for buttons that open a menu: whether it is open. */
  expanded?: boolean;
  disabled?: boolean;
  /** `bare` sits inside a pill: no fill until hover or pressed. */
  bare?: boolean;
  onClick: (e: MouseEvent<HTMLButtonElement>) => void;
  children: ReactNode;
};

/** The round 36px button of the viewer and editor chrome. */
export function ToolButton({ label, description, shortcut, pressed, expanded, disabled, bare, onClick, children }: Props) {
  return (
    <button
      type="button"
      className={bare ? "rf-capture-viewer-btn rf-capture-tool relative" : "rf-capture-viewer-btn relative"}
      aria-label={label}
      aria-pressed={pressed}
      aria-haspopup={expanded === undefined ? undefined : "menu"}
      aria-expanded={expanded}
      data-tooltip={description ? `${label}: ${description}` : label}
      data-tooltip-shortcut={disabled ? undefined : shortcut}
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onClick}
    >
      {children}
    </button>
  );
}
