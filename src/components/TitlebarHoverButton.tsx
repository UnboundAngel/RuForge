import type { ButtonHTMLAttributes, ReactNode } from "react";
import { titlebarIconButtonClass } from "./titlebarButtonClasses";

type TitlebarHoverButtonProps = {
  tooltip: string;
  children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>;

/** Title bar icon control: shared hover/focus treatment; tooltip via `data-tooltip`. */
export function TitlebarHoverButton({
  tooltip,
  children,
  className = "",
  type = "button",
  ...rest
}: TitlebarHoverButtonProps) {
  return (
    <div className="relative flex h-10 w-10 flex-shrink-0 items-center justify-center">
      <button
        type={type}
        data-tooltip={tooltip}
        className={`${titlebarIconButtonClass} ${className}`}
        {...rest}
      >
        {children}
      </button>
    </div>
  );
}
