import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { ChevronRight } from "@/components/icons/blade/icons";
import { cn } from "@/lib/utils";
import {
  MUSIC_MENU_EDGE_PAD,
  MUSIC_MENU_WIDTH,
  menuAccentStyle,
  placeSideFlyout,
  snapToDevicePixel,
} from "./musicMenuPlacement";
import { MusicMenuRow, type MenuTheme, type MusicMenuTone } from "./musicMenuUi";
import { FLYOUT_ATTR, PANEL_ATTR, panelClass } from "./musicMenuTokens";

const FLYOUT_OPEN_DELAY_MS = 120;
/** Grace for cutting diagonally across a neighbouring row on the way into the flyout. */
const FLYOUT_CLOSE_DELAY_MS = 250;

/** Submenu beside the menu that owns `anchor` (a row or notch), placed by `placeSideFlyout`. */
function MusicMenuFlyout({
  anchor,
  ariaLabel,
  measureKey,
  width = MUSIC_MENU_WIDTH,
  onMouseEnter,
  children,
}: {
  anchor: HTMLElement;
  ariaLabel: string;
  measureKey?: string | number;
  width?: number;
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
    const { left, top } = placeSideFlyout(
      anchor.getBoundingClientRect(),
      panel,
      { width: el.offsetWidth, height: el.offsetHeight },
      { width: window.innerWidth, height: window.innerHeight },
    );
    setPos({ left: snapToDevicePixel(left), top: snapToDevicePixel(top) });
  }, [anchor, measureKey]);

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

/** Hover intent shared by flyout rows and notches: open after a beat, close when the pointer moves to a sibling row. */
function useFlyoutAnchor() {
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

  return {
    anchor,
    open,
    openedByClick,
    cancel,
    onEnter: (el: HTMLElement) => {
      rowRef.current = el;
      if (anchor) cancel();
      else later(() => setAnchor(el), FLYOUT_OPEN_DELAY_MS);
    },
    onClickOpen: () => {
      cancel();
      setOpenedByClick(true);
      if (rowRef.current) setAnchor(rowRef.current);
    },
  };
}

type FlyoutProps = {
  ariaLabel: string;
  /** Narrower submenus for short pick lists; defaults to the menu width. */
  flyoutWidth?: number;
  /** `openedByClick` lets the flyout focus its first control only when the user clicked in. */
  renderFlyout: (openedByClick: boolean) => ReactNode;
};

function FlyoutPortal({
  flyout,
  ariaLabel,
  flyoutWidth,
  renderFlyout,
}: FlyoutProps & { flyout: ReturnType<typeof useFlyoutAnchor> }) {
  if (!flyout.anchor) return null;
  return (
    <MusicMenuFlyout
      anchor={flyout.anchor}
      ariaLabel={ariaLabel}
      width={flyoutWidth}
      onMouseEnter={flyout.cancel}
    >
      {renderFlyout(flyout.openedByClick)}
    </MusicMenuFlyout>
  );
}

/** Row that opens a submenu beside the menu on hover (or click), like Spotify's submenus. */
export function MusicMenuFlyoutRow({
  icon,
  label,
  tone,
  disabled = false,
  ...flyoutProps
}: FlyoutProps & { icon: ReactNode; label: string; tone: MusicMenuTone; disabled?: boolean }) {
  const flyout = useFlyoutAnchor();
  return (
    <>
      <MusicMenuRow
        tone={tone}
        label={label}
        icon={icon}
        expanded={disabled ? undefined : flyout.open}
        onMouseEnter={(e) => flyout.onEnter(e.currentTarget)}
        onClick={disabled ? undefined : flyout.onClickOpen}
        trailing={<ChevronRight size={12} className="shrink-0 text-white/35" aria-hidden />}
      />
      {disabled ? null : <FlyoutPortal flyout={flyout} {...flyoutProps} />}
    </>
  );
}

/**
 * Square button at the end of a row that opens a submenu the same way, for rarely used extras
 * that should not cost the menu a whole row.
 */
export function MusicMenuFlyoutNotch({ icon, ...flyoutProps }: FlyoutProps & { icon: ReactNode }) {
  const flyout = useFlyoutAnchor();
  return (
    <>
      <button
        type="button"
        aria-label={flyoutProps.ariaLabel}
        aria-haspopup="menu"
        aria-expanded={flyout.open}
        onMouseEnter={(e) => flyout.onEnter(e.currentTarget)}
        onClick={flyout.onClickOpen}
        className={cn(
          "flex h-7 w-7 shrink-0 items-center justify-center rounded-md border-0 text-white/55 outline-none transition-colors duration-100 hover:bg-white/[0.07] hover:text-white",
          flyout.open && "bg-white/[0.07] text-white",
        )}
      >
        {icon}
      </button>
      <FlyoutPortal flyout={flyout} {...flyoutProps} />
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
