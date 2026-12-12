import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { HoverMarqueeText } from "./HoverMarqueeText";

export type MusicMenuTone = {
  icon: string;
};

export type MusicMenuRowVariant = "default" | "danger";

/** One menu kit for every mode; the theme only swaps the palette (Music red on black, Library sand gold on brown). */
export type MenuTheme = "music" | "library";

const MENU_ACCENT = "var(--rf-menu-accent,var(--music-accent))";

const ROW_HOVER: Record<MusicMenuRowVariant, string> = {
  default: "hover:text-white hover:bg-white/[0.07]",
  danger:
    "hover:text-[color:var(--rf-menu-danger,var(--music-accent))] hover:bg-[color-mix(in_srgb,var(--rf-menu-danger,var(--music-accent))_14%,transparent)] [&:hover_.rf-menu-row-icon]:!text-[color:var(--rf-menu-danger,var(--music-accent))]",
};

export const MUSIC_MENU_ICON_SIZE = 13;

/** Plain menu: gray icons; the accent marks only the active row. */
const NEUTRAL_TONE: MusicMenuTone = {
  icon: "var(--rf-menu-icon,#b3b3b3)",
};

export const MUSIC_MENU_TONES = {
  playback: NEUTRAL_TONE,
  transport: NEUTRAL_TONE,
  player: NEUTRAL_TONE,
  navigate: NEUTRAL_TONE,
  queue: NEUTRAL_TONE,
  playlist: NEUTRAL_TONE,
  file: NEUTRAL_TONE,
} satisfies Record<string, MusicMenuTone>;

import {
  MUSIC_MENU_EDGE_PAD,
  MUSIC_MENU_WIDTH,
  menuAccentStyle,
  placeMusicFloatingMenu,
  type MusicMenuPlacement,
} from "./musicMenuPlacement";
export {
  MUSIC_MENU_WIDTH,
  menuAccentOf,
  menuAnchorPoint,
  placeMusicFloatingMenu,
  type MenuAt,
  type MusicMenuPlacement,
} from "./musicMenuPlacement";

import { dismissMusicMenuPointer, useMusicMenuEscape } from "./musicMenuDismiss";
export { dismissMusicMenuPointer, useMusicMenuEscape, useMusicMenuOutsideDismiss } from "./musicMenuDismiss";

const PANEL_BASE =
  "border rounded-[12px] shadow-2xl overflow-y-auto overflow-x-hidden rf-scrollbar p-1 flex flex-col";

/**
 * Floating menus portal to body, outside `[data-music-mode]`, so `music` redeclares its palette.
 * `library` reads the mode tokens, so a panel rendered in place (notification center) follows the mode it sits in.
 */
/** Fill and edge of a Music menu, for other floating Music chrome that should read as the same kit. */
export const MUSIC_MENU_SURFACE = "[--music-menu-fill:#0f0f0f] bg-[color:var(--music-menu-fill)] border-white/[0.1]";

const PANEL_THEME: Record<MenuTheme, string> = {
  music: `[--music-accent:#ff0033] ${MUSIC_MENU_SURFACE}`,
  library:
    "[--rf-menu-accent:var(--accent)] [--rf-menu-danger:#f87171] [--rf-menu-icon:#a3a3a3] bg-[color:var(--rf-popover-bg)] border-white/[0.06]",
};

export function panelClass(theme: MenuTheme) {
  return cn(PANEL_BASE, PANEL_THEME[theme]);
}

export function MusicMenuPanel({
  className,
  children,
  theme = "music",
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & { theme?: MenuTheme }) {
  return (
    <div className={cn(panelClass(theme), className)} {...rest}>
      {children}
    </div>
  );
}

/** `label` names the group for screen readers; the hairline between groups is the only visual grouping. */
export function MusicMenuSection({
  label,
  children,
}: {
  label: string;
  tone?: MusicMenuTone;
  children: ReactNode;
}) {
  return (
    <section
      role="group"
      aria-label={label}
      className="flex flex-col [section+&]:mt-1 [section+&]:border-t [section+&]:border-white/[0.06] [section+&]:pt-1"
    >
      {children}
    </section>
  );
}

export function MusicMenuRow({
  icon,
  label,
  onClick,
  disabled = false,
  tone,
  active = false,
  trailing,
  variant = "default",
  onMouseEnter,
  expanded,
}: {
  /** Leave out for plain pick lists so labels start at the row padding. */
  icon?: ReactNode;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  tone: MusicMenuTone;
  active?: boolean;
  trailing?: ReactNode;
  /** `danger` turns hover red for destructive actions like delete. */
  variant?: MusicMenuRowVariant;
  onMouseEnter?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  /** Keeps the hover look while this row's flyout is open. */
  expanded?: boolean;
}) {
  const iconColor = active ? MENU_ACCENT : tone.icon;

  if (disabled || !onClick) {
    return (
      <div
        className="flex items-center gap-2 w-full px-2 h-7 rounded-md text-[12px] text-white/28 cursor-default"
        aria-disabled="true"
      >
        {icon != null ? (
          <span className="shrink-0" style={{ color: iconColor, opacity: 0.45 }}>
            {icon}
          </span>
        ) : null}
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {trailing}
      </div>
    );
  }

  return (
    <button
      type="button"
      className={cn(
        "flex items-center gap-2 w-full px-2 h-7 rounded-md text-[12px] text-[#cfcfcf]",
        "border-0 outline-none text-left cursor-pointer transition-colors duration-100",
        ROW_HOVER[variant],
        (active || expanded) && "text-white",
        expanded && "bg-white/[0.07]",
      )}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      aria-haspopup={expanded === undefined ? undefined : "menu"}
      aria-expanded={expanded}
    >
      {icon != null ? (
        <span className="rf-menu-row-icon shrink-0 transition-colors duration-100" style={{ color: iconColor }}>
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1">
        <HoverMarqueeText text={label} slow />
      </span>
      {trailing}
    </button>
  );
}

export function MusicMenuSubmenuRow({
  icon,
  label,
  value,
  onClick,
  tone,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  onClick: () => void;
  tone: MusicMenuTone;
}) {
  return (
    <MusicMenuRow
      tone={tone}
      label={label}
      icon={icon}
      onClick={onClick}
      trailing={(
        <>
          <span className="shrink-0 tabular-nums text-[11px] text-white/45">{value}</span>
          <ChevronRight size={12} className="shrink-0 text-white/35" aria-hidden />
        </>
      )}
    />
  );
}

type FloatingMenuProps = {
  open: boolean;
  x: number;
  y: number;
  onClose: () => void;
  ariaLabel: string;
  measureKey?: string | number | boolean;
  placement?: MusicMenuPlacement;
  theme?: MenuTheme;
  /** From `menuAccentOf(trigger)`, when the trigger sits in a scope that overrides the accent. */
  accent?: string;
  /** `fit` sizes the panel to its rows, never narrower than `minWidth`. */
  width?: number | "fit";
  minWidth?: number;
  /** `end` treats `x` as the panel's right edge, for menus sized to their content. */
  anchorEdge?: "start" | "end";
  children: ReactNode;
};

const FIT_MAX_WIDTH = 280;
export const FLYOUT_ATTR = "data-music-menu-flyout";
export const PANEL_ATTR = "data-music-menu-panel";

export function MusicFloatingMenu({
  open,
  x,
  y,
  onClose,
  ariaLabel,
  measureKey,
  placement = "anchor",
  theme = "music",
  accent,
  width = MUSIC_MENU_WIDTH,
  minWidth,
  anchorEdge = "start",
  children,
}: FloatingMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const [placed, setPlaced] = useState(false);

  useLayoutEffect(() => {
    if (!open || !menuRef.current) {
      setPlaced(false);
      return;
    }
    // offset sizes ignore the entrance scale; the bounding rect would read the menu ~4% short.
    const { offsetWidth, offsetHeight } = menuRef.current;
    const left = anchorEdge === "end" ? x - offsetWidth : x;
    setPos(placeMusicFloatingMenu(left, y, offsetWidth, offsetHeight, placement));
    setPlaced(true);
  }, [open, x, y, measureKey, placement, anchorEdge]);

  useMusicMenuEscape(open, onClose);

  useEffect(() => {
    if (!open) return;
    const handle = (e: MouseEvent) => {
      const target = e.target as Element | null;
      // Flyouts portal separately, so clicks inside them are not "outside" this menu.
      if (target?.closest?.(`[${FLYOUT_ATTR}]`)) return;
      if (menuRef.current && !menuRef.current.contains(target as Node)) {
        dismissMusicMenuPointer(e);
        onClose();
      }
    };
    document.addEventListener("mousedown", handle, { capture: true });
    return () => document.removeEventListener("mousedown", handle, { capture: true });
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <>
      <div
        className="fixed inset-0 z-[9998]"
        aria-hidden
        onMouseDown={(e) => {
          dismissMusicMenuPointer(e);
          onClose();
        }}
      />
      <motion.div
        ref={menuRef}
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: placed ? 1 : 0, scale: placed ? 1 : 0.96 }}
        exit={{ opacity: 0, scale: 0.96 }}
        transition={{ duration: 0.1, ease: "easeOut" }}
        style={{
          ...menuAccentStyle(accent),
          position: "fixed",
          left: pos.left,
          top: pos.top,
          zIndex: 9999,
          width: width === "fit" ? "max-content" : width,
          minWidth,
          maxWidth: width === "fit" ? FIT_MAX_WIDTH : undefined,
          maxHeight: `calc(100vh - ${MUSIC_MENU_EDGE_PAD * 2}px)`,
        }}
        className={panelClass(theme)}
        aria-label={ariaLabel}
        {...{ [PANEL_ATTR]: theme }}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </motion.div>
    </>,
    document.body,
  );
}

