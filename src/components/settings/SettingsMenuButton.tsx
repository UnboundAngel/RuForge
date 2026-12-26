import type { ReactNode } from "react";
import { ChevronDown } from "@/components/icons/blade/icons";
import { menuAccentOf } from "@/components/music/musicMenuUi";
import { cn } from "@/lib/utils";
import { SettingsButton } from "./SettingsButton";

const MENU_GAP = 6;

export type SettingsMenuAt = { x: number; y: number; minWidth: number; accent?: string };

/** Trigger for a Settings dropdown. Toggles `at`, the point the menu opens at plus the accent of the scope the trigger sits in. */
export function SettingsMenuButton({
  at,
  onAt,
  align = "end",
  ariaLabel,
  className,
  children,
}: {
  at: SettingsMenuAt | null;
  onAt: (next: SettingsMenuAt | null) => void;
  /** Which trigger edge the menu lines up with. */
  align?: "start" | "end";
  ariaLabel?: string;
  className?: string;
  children: ReactNode;
}) {
  const openFrom = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    onAt({
      x: align === "end" ? r.right : r.left,
      y: r.bottom + MENU_GAP,
      minWidth: r.width,
      accent: menuAccentOf(el),
    });
  };

  return (
    <SettingsButton
      className={cn("gap-1.5", className)}
      aria-haspopup="menu"
      aria-expanded={at != null}
      aria-label={ariaLabel}
      onClick={(e) => (at ? onAt(null) : openFrom(e.currentTarget))}
    >
      {children}
      <ChevronDown
        size={14}
        className={cn("text-stone-400 transition-transform duration-150", at && "rotate-180")}
        aria-hidden
      />
    </SettingsButton>
  );
}
