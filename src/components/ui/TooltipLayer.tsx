import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import { TooltipBubble, type TooltipCaret as Caret } from "@/components/ui/TooltipBubble";
import {
  boxUnderNativeSurface,
  hideTooltipOverlay,
  showTooltipOverlay,
} from "@/lib/tooltipOverlayHost";

type TipPos = { top: number; left: number };

const SHORTCUT_SUFFIX = /^(.*\S)\s*\(((?:Ctrl|Alt|Shift|Meta)\+[^)]+)\)$/;

function splitShortcut(text: string): { label: string; shortcut: string | null } {
  const m = SHORTCUT_SUFFIX.exec(text);
  return m ? { label: m[1], shortcut: m[2] } : { label: text, shortcut: null };
}

type TipSide = "auto" | "right" | "left";

function readSide(anchor: HTMLElement): TipSide {
  const side = anchor.getAttribute("data-tooltip-side");
  return side === "right" || side === "left" ? side : "auto";
}

/** Small controls point their tip at themselves with a half diamond. */
function wantsCaret(anchor: HTMLElement): boolean {
  return anchor.hasAttribute("data-tooltip-caret");
}

const CARET_INSET = 10;

/** Null when a clamped tip ends up overlapping its anchor and has nothing clear to point across. */
function caretFor(anchor: DOMRect, tip: DOMRect, pos: TipPos): Caret | null {
  const clamp = (v: number, size: number) => Math.max(CARET_INSET, Math.min(v, size - CARET_INSET));
  const x = clamp(anchor.left + anchor.width / 2 - pos.left, tip.width);
  const y = clamp(anchor.top + anchor.height / 2 - pos.top, tip.height);
  if (pos.top + tip.height <= anchor.top) return { dir: "down", at: x };
  if (pos.top >= anchor.bottom) return { dir: "up", at: x };
  if (pos.left + tip.width <= anchor.left) return { dir: "right", at: y };
  if (pos.left >= anchor.right) return { dir: "left", at: y };
  return null;
}

function clampTip(anchor: DOMRect, tip: DOMRect, side: TipSide, caret = false): TipPos {
  const pad = 8;
  const gap = caret ? 11 : side === "auto" ? 8 : 10;
  if (side !== "auto") {
    const rightOf = anchor.right + gap;
    const leftOf = anchor.left - gap - tip.width;
    const fitsRight = rightOf + tip.width <= window.innerWidth - pad;
    const fitsLeft = leftOf >= pad;
    let left: number;
    if (side === "right") left = fitsRight ? rightOf : Math.max(pad, leftOf);
    else left = fitsLeft || !fitsRight ? Math.max(pad, leftOf) : rightOf;
    const top = anchor.top + anchor.height / 2 - tip.height / 2;
    return {
      top: Math.max(pad, Math.min(top, window.innerHeight - tip.height - pad)),
      left,
    };
  }

  const maxTop = window.innerHeight - tip.height - pad;
  const maxLeft = window.innerWidth - tip.width - pad;
  const above = anchor.top - tip.height - gap;
  const below = anchor.bottom + gap;

  // Strip-height windows (condensed mini player) fit neither above nor below, so go beside the anchor.
  if (above < pad && below > maxTop) {
    const leftSide = anchor.left - gap - tip.width;
    const rightSide = anchor.right + gap;
    const left = leftSide >= pad ? leftSide : rightSide <= maxLeft ? rightSide : Math.max(pad, Math.min(leftSide, maxLeft));
    const top = anchor.top + anchor.height / 2 - tip.height / 2;
    return { top: Math.max(pad, Math.min(top, maxTop)), left };
  }

  const top = above >= pad ? above : below;
  let left = anchor.left + anchor.width / 2 - tip.width / 2;
  left = Math.max(pad, Math.min(left, maxLeft));

  return { top, left };
}

/** Labels longer than this wrap onto a second line instead of running past the pill. */
const WRAP_AFTER_CHARS = 36;

/** Music chrome anchors; the Music shell mounts its own layer so it can hide tips under Explore. */
const MUSIC_TOOLTIP_SELECTOR = ".rf-music-tooltip-anchor[data-tooltip]";
/**
 * Every other `data-tooltip` in the app. Use it instead of the native `title` attribute.
 * Optional: `data-tooltip-side="right"` (sidebar rail) or `"left"` (controls stacked on a right
 * edge, so the tip never covers their neighbors), `data-tooltip-shortcut` (key chip),
 * `data-tooltip-caret` (half diamond pointing at small controls like reaction pills).
 */
const APP_TOOLTIP_SELECTOR = "[data-tooltip]:not(.rf-music-tooltip-anchor)";

type Props = {
  /** Which anchors this layer serves (`closest()` selector; the anchor carries `data-tooltip`). */
  selector: string;
};

/**
 * Portal tooltips: hover or focus any anchor matching `selector` to show its `data-tooltip`.
 * A tip that would land on a YouTube webview paints in the tooltip overlay webview instead,
 * because the webview covers main's DOM.
 */
export function TooltipLayer({ selector }: Props) {
  const tipRef = useRef<HTMLSpanElement>(null);
  const anchorRef = useRef<HTMLElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const viaPointerRef = useRef(false);
  const [label, setLabel] = useState<string | null>(null);
  const [pos, setPos] = useState<TipPos | null>(null);
  const [caret, setCaret] = useState<Caret | null>(null);
  const [shownAnchor, setShownAnchor] = useState<HTMLElement | null>(null);
  const [inOverlay, setInOverlay] = useState(false);
  // Remount (and replay the entrance) per anchor, never per label, so live text updates in place.
  const [tipKey, setTipKey] = useState(0);

  const updatePos = useCallback(() => {
    const anchor = anchorRef.current;
    const tip = tipRef.current;
    if (!anchor || !tip) return;
    const a = anchor.getBoundingClientRect();
    const t = tip.getBoundingClientRect();
    const side = readSide(anchor);
    const withCaret = wantsCaret(anchor);
    const next = clampTip(a, t, side, withCaret);
    setPos(next);
    setCaret(withCaret ? caretFor(a, t, next) : null);
  }, []);

  const show = useCallback((anchor: HTMLElement) => {
    // A pointer drag (Your Library reorder) passes over anchors that should stay quiet.
    if (document.documentElement.dataset.rfDragging !== undefined) return;
    const text = anchor.getAttribute("data-tooltip")?.trim();
    if (!text) return;
    anchorRef.current = anchor;
    setShownAnchor(anchor);
    setTipKey((k) => k + 1);
    setLabel(text);
  }, []);

  const hide = useCallback(() => {
    anchorRef.current = null;
    setShownAnchor(null);
    setLabel(null);
    setPos(null);
    setCaret(null);
    setInOverlay(false);
    hideTooltipOverlay();
  }, []);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      pointerRef.current = { x: e.clientX, y: e.clientY };
    };

    const onPointerOver = (e: PointerEvent) => {
      pointerRef.current = { x: e.clientX, y: e.clientY };
      const target = e.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest(selector);
      if (!(anchor instanceof HTMLElement)) {
        // An anchor that unmounted or collapsed under the pointer never fires pointerout.
        if (anchorRef.current && !anchorRef.current.contains(target)) hide();
        return;
      }
      if (anchorRef.current === anchor) return;
      viaPointerRef.current = true;
      show(anchor);
    };

    const onPointerOut = (e: PointerEvent) => {
      if (e.relatedTarget == null) pointerRef.current = null;
      const anchor = anchorRef.current;
      if (!anchor) return;
      const related = e.relatedTarget;
      if (related instanceof Node && anchor.contains(related)) return;
      hide();
    };

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest(selector);
      if (!(anchor instanceof HTMLElement)) return;
      // Pressing a hovered button focuses it; showing again would replay the entrance mid-press.
      if (anchorRef.current === anchor) return;
      viaPointerRef.current = false;
      show(anchor);
    };

    const onFocusOut = (e: FocusEvent) => {
      const anchor = anchorRef.current;
      if (!anchor) return;
      const related = e.relatedTarget;
      if (related instanceof Node && anchor.contains(related)) return;
      hide();
    };

    // A native drag swallows pointer events, so the tip would ride along until the next hover.
    const onDragStart = () => hide();

    document.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("dragstart", onDragStart);
    document.addEventListener("pointerover", onPointerOver);
    document.addEventListener("pointerout", onPointerOut);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("dragstart", onDragStart);
      document.removeEventListener("pointerover", onPointerOver);
      document.removeEventListener("pointerout", onPointerOut);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, [selector, show, hide]);

  useEffect(() => hideTooltipOverlay, []);

  // Toggle buttons swap their label on click while the pointer is still on them.
  useEffect(() => {
    const anchor = shownAnchor;
    if (!anchor) return;
    const sync = () => {
      const text = anchor.getAttribute("data-tooltip")?.trim();
      if (text) setLabel(text);
      else hide();
    };
    const observer = new MutationObserver(sync);
    observer.observe(anchor, { attributes: true, attributeFilter: ["data-tooltip"] });
    // The label may have changed in the same commit that showed the tip, before we were watching.
    sync();
    return () => observer.disconnect();
  }, [shownAnchor, hide]);

  useLayoutEffect(() => {
    if (!label) return;
    updatePos();
    // A background window gets wheel scrolls but no pointer events, so content slides under a still pointer.
    const onScroll = () => {
      const anchor = anchorRef.current;
      const point = pointerRef.current;
      if (anchor && point && viaPointerRef.current) {
        const under = document.elementFromPoint(point.x, point.y);
        if (!under || !anchor.contains(under)) {
          const next = under?.closest(selector);
          if (next instanceof HTMLElement) show(next);
          else hide();
          return;
        }
      }
      updatePos();
    };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", updatePos);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", updatePos);
    };
  }, [label, shownAnchor, selector, show, hide, updatePos]);

  const wrap = (label?.length ?? 0) > WRAP_AFTER_CHARS;
  const split = splitShortcut(label ?? "");
  const text = split.label;
  const shortcut = shownAnchor?.getAttribute("data-tooltip-shortcut")?.trim() || split.shortcut;

  // Main's copy stays laid out (hidden) as the measuring source for the overlay's size.
  useEffect(() => {
    const tip = tipRef.current;
    if (!label || !pos || !tip) return;
    const { width, height } = tip.getBoundingClientRect();
    const box = { left: pos.left, top: pos.top, width, height };
    const under = boxUnderNativeSurface(box);
    setInOverlay(under);
    if (under) void showTooltipOverlay({ key: tipKey, text, shortcut, wrap, caret, width }, box);
    else hideTooltipOverlay();
  }, [label, pos, caret, tipKey, text, shortcut, wrap]);

  if (!label || typeof document === "undefined") return null;

  return createPortal(
    <TooltipBubble
      key={tipKey}
      bubbleRef={tipRef}
      text={text}
      shortcut={shortcut}
      wrap={wrap}
      caret={caret}
      style={{
        ...(pos ? { top: pos.top, left: pos.left } : { top: -9999, left: -9999 }),
        ...(inOverlay ? { visibility: "hidden" } : null),
      }}
    />,
    document.body,
  );
}

export function MusicTooltipLayer() {
  return <TooltipLayer selector={MUSIC_TOOLTIP_SELECTOR} />;
}

export function AppTooltipLayer() {
  return <TooltipLayer selector={APP_TOOLTIP_SELECTOR} />;
}
