import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

import { playerBarChromeClass, playerBarInnerBtnClass } from "./playerBarClasses";

export function PlayerBarInnerButton({
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`${playerBarInnerBtnClass} ${className}`} {...props} />
  );
}

export function PlayerBarTextBubble({
  children,
  className = "",
  onClick,
  expanded,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  /** For a bubble that opens a popover: holds the hover fill while it is open. */
  expanded?: boolean;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      aria-expanded={expanded}
      className={cn(
        "inline-flex h-9 max-w-full shrink-0 items-center rounded-full px-2.5 text-[12px] font-medium tabular-nums text-white",
        playerBarChromeClass,
        expanded && "bg-white/[0.11]",
        className,
      )}
    >
      {children}
    </Tag>
  );
}

export function PlayerBarGroupBubble({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex h-9 shrink-0 items-center gap-0 rounded-full p-[3px] ${playerBarChromeClass} ${className}`}
    >
      {children}
    </div>
  );
}
