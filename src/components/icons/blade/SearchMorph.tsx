import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { useBladeSprings, type SpringTuning } from "./bladeMotion";
import { drawSearch } from "./bladeSearchPanel";
import "./searchMorph.css";

const TUNING: readonly SpringTuning[] = [[16, 0.86]];

type Props = {
  open: boolean;
  /** Closed icon size in px. */
  size: number;
  /** The open field's corner radius in px. */
  radius: number;
  /** Which end of the field the closed icon sits at. */
  anchor?: "left" | "right";
  /** The field's background, which the drawing takes over. */
  fillClass: string;
  /** The real caret's colour, when it differs from the icon's. */
  caretClass?: string;
};

/**
 * A magnifier whose ring stretches into its field and whose handle stands up as the caret.
 * Sits in a square button as tall as the field, inside a `data-search-field` box holding the input.
 */
export function SearchMorph({ open, size, radius, anchor = "left", fillClass, caretClass }: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const at = useRef(0);
  const openWidth = useRef(0);

  const paint = ([p]: number[]) => {
    const svg = ref.current;
    const field = svg?.closest<HTMLElement>("[data-search-field]");
    const input = field?.querySelector("input");
    if (!svg || !field || !input) return;
    at.current = p;
    // A closed field is only as wide as its button, so closing draws from the width it had open.
    if (open) openWidth.current = field.offsetWidth;
    const width = openWidth.current || field.offsetWidth;
    const height = field.offsetHeight;
    const left = anchor === "right" ? width - height : 0;
    const frame = drawSearch(p, { width, height, radius, size, left });
    svg.style.width = `${width}px`;
    svg.style.height = `${height}px`;
    const [fill, rim, caret] = svg.children;
    fill.setAttribute("d", frame.fill);
    fill.setAttribute("opacity", String(Math.min(1, Math.max(0, p))));
    rim.setAttribute("d", frame.rim);
    caret.setAttribute("d", frame.caret);
    field.toggleAttribute("data-set", p === 1);
    // The text shows only inside the ring as it passes.
    input.style.clipPath =
      open && p !== 1
        ? `inset(-4px ${Math.max(0, input.offsetWidth - frame.x1)}px -4px ${Math.max(0, frame.x0)}px)`
        : "";
  };
  useBladeSprings([open ? 1 : 0], TUNING, paint);

  useEffect(() => {
    const field = ref.current?.closest("[data-search-field]");
    if (!field) return;
    const watch = new ResizeObserver(() => paint([at.current]));
    watch.observe(field);
    return () => watch.disconnect();
  });

  return (
    <svg
      ref={ref}
      className={cn("rf-search-morph", anchor === "right" ? "right-0" : "left-0")}
      fill="currentColor"
      aria-hidden
    >
      <path className={fillClass} />
      <path data-p="rim" fillRule="evenodd" />
      <path data-p="caret" className={cn("transition-[fill] duration-200", open && caretClass)} />
    </svg>
  );
}
