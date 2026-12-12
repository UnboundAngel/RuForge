import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { ChevronRight } from "lucide-react";
import { MUSIC_MENU_EDGE_PAD, MUSIC_MENU_WIDTH, menuAccentStyle } from "./musicMenuPlacement";
import {
  FLYOUT_ATTR,
  MusicMenuRow,
  PANEL_ATTR,
  panelClass,
  type MenuTheme,
  type MusicMenuTone,
} from "./musicMenuUi";

const FLYOUT_GAP = 4;
const FLYOUT_OPEN_DELAY_MS = 120;
/** Grace for cutting diagonally across a neighbouring row on the way into the flyout. */
const FLYOUT_CLOSE_DELAY_MS = 250;

/**
 * Submenu beside the menu that owns `anchor` (a row): opens to the right, flips left when there
 * is no room, top-aligned with the row (or centered on the menu) and slid to stay on screen.
 */
function MusicMenuFlyout({
  anchor,
  ariaLabel,
  measureKey,
  width = MUSIC_MENU_WIDTH,
  centered = false,
  onMouseEnter,
  children,
}: {
  anchor: HTMLElement;
  ariaLabel: string;
  measureKey?: string | number;
  width?: number;
  centered?: boolean;
  onMouseEnter?: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [theme, setTheme] = useState<MenuTheme>("music");
  const [accent, setAccent] = useState<string>();

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ownerEl = anchor.closest(`[${PANEL_ATTR}]`);
    const panel = ownerEl?.getBoundingClientRect() ?? anchor.getBoundingClientRect();
    setTheme(ownerEl?.getAttribute(PANEL_ATTR) === "library" ? "library" : "music");
    setAccent(ownerEl ? getComputedStyle(ownerEl).getPropertyValue("--rf-menu-accent").trim() || undefined : undefined);
    const row = anchor.getBoundingClientRect();
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    let left = panel.right + FLYOUT_GAP;
    if (left + width > window.innerWidth - MUSIC_MENU_EDGE_PAD) left = panel.left - width - FLYOUT_GAP;
    left = Math.max(MUSIC_MENU_EDGE_PAD, left);
    // Offset by the panel's own padding so the flyout's first row lines up with this one.
    let top = centered ? panel.top + (panel.height - height) / 2 : row.top - 5;
    top = Math.min(top, window.innerHeight - height - MUSIC_MENU_EDGE_PAD);
    top = Math.max(MUSIC_MENU_EDGE_PAD, top);
    setPos({ left, top });
  }, [anchor, measureKey, centered]);

  return createPortal(
    <motion.div
      ref={ref}
      initial={{ opacity: 0 }}
      animate={{ opacity: pos ? 1 : 0 }}
      transition={{ duration: 0.1, ease: "easeOut" }}
      style={{
        ...menuAccentStyle(accent),
        position: "fixed",
        left: pos?.left ?? 0,
        top: pos?.top ?? 0,
        zIndex: 10000,
        width,
        maxHeight: `calc(100vh - ${MUSIC_MENU_EDGE_PAD * 2}px)`,
      }}
      className={panelClass(theme)}
      role="menu"
      aria-label={ariaLabel}
      {...{ [FLYOUT_ATTR]: "" }}
      onMouseEnter={onMouseEnter}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {children}
    </motion.div>,
    document.body,
  );
}

/** Row that opens a submenu beside the menu on hover (or click), like Spotify's submenus. */
export function MusicMenuFlyoutRow({
  icon,
  label,
  tone,
  ariaLabel,
  disabled = false,
  flyoutWidth,
  flyoutCentered,
  renderFlyout,
}: {
  icon: ReactNode;
  label: string;
  tone: MusicMenuTone;
  ariaLabel: string;
  disabled?: boolean;
  /** Narrower submenus for short pick lists; defaults to the menu width. */
  flyoutWidth?: number;
  /** Tall flyouts center on the menu so they do not hang far below it. */
  flyoutCentered?: boolean;
  /** `openedByClick` lets the flyout focus its first control only when the user clicked in. */
  renderFlyout: (openedByClick: boolean) => ReactNode;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [openedByClick, setOpenedByClick] = useState(false);
  const rowRef = useRef<HTMLElement | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const later = (fn: () => void, ms: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(fn, ms);
  };
  const cancel = () => window.clearTimeout(timer.current);

  const open = anchor != null;
  useEffect(() => {
    // Always on, so brushing past the row also cancels a pending open.
    const onMove = (e: MouseEvent) => {
      if (!isPointerOnSiblingMenuRow(e.target, rowRef.current)) return;
      if (open) later(() => setAnchor(null), FLYOUT_CLOSE_DELAY_MS);
      else cancel();
    };
    document.addEventListener("mousemove", onMove);
    return () => document.removeEventListener("mousemove", onMove);
  }, [open]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <>
      <MusicMenuRow
        tone={tone}
        label={label}
        icon={icon}
        expanded={disabled ? undefined : open}
        onMouseEnter={(e) => {
          const el = e.currentTarget;
          rowRef.current = el;
          if (anchor) cancel();
          else later(() => setAnchor(el), FLYOUT_OPEN_DELAY_MS);
        }}
        onClick={
          disabled
            ? undefined
            : () => {
                cancel();
                setOpenedByClick(true);
                if (rowRef.current) setAnchor(rowRef.current);
              }
        }
        trailing={<ChevronRight size={12} className="shrink-0 text-white/35" aria-hidden />}
      />
      {anchor && !disabled && (
        <MusicMenuFlyout
          anchor={anchor}
          ariaLabel={ariaLabel}
          width={flyoutWidth}
          centered={flyoutCentered}
          onMouseEnter={cancel}
        >
          {renderFlyout(openedByClick)}
        </MusicMenuFlyout>
      )}
    </>
  );
}

/** Pointer over the owning menu but off this row and its flyout: the flyout should close. */
function isPointerOnSiblingMenuRow(target: EventTarget | null, row: HTMLElement | null): boolean {
  const el = target as Element | null;
  if (!el?.closest || !row) return false;
  if (row.contains(el) || el.closest(`[${FLYOUT_ATTR}]`)) return false;
  return el.closest(`[${PANEL_ATTR}]`) === row.closest(`[${PANEL_ATTR}]`);
}
