import type { RefObject } from "react";
import type { Box } from "./doc/markTypes";
import { unionBox } from "./tools/geom";
import { boxHandles, markHandles, selectionFrame, type Handle } from "./tools/handles";
import type { OverlayState } from "./tools/index";

const SVG_NS = "http://www.w3.org/2000/svg";
const HANDLE_PX = 9;
const FRAME_PAD_PX = 4;
const HANDLE_CLASS = "fill-white stroke-[var(--accent)]";

/** Image px coordinates; the pipeline paints it imperatively per frame, React only mounts it. */
export function SelectionOverlay({ svgRef, natW, natH }: { svgRef: RefObject<SVGSVGElement | null>; natW: number; natH: number }) {
  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${natW} ${natH}`}
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
    >
      <rect display="none" className="fill-[var(--accent)]/10 stroke-[var(--accent)]" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
      <g>
        <rect display="none" className="fill-none stroke-[var(--accent)]" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        <g />
      </g>
      <g display="none">
        <path className="fill-black/55" fillRule="evenodd" />
        <rect className="fill-none stroke-white" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        <g />
      </g>
    </svg>
  );
}

function place(el: Element, b: Box | null, pad: number) {
  if (!b) return el.setAttribute("display", "none");
  el.removeAttribute("display");
  el.setAttribute("x", String(b.x - pad));
  el.setAttribute("y", String(b.y - pad));
  el.setAttribute("width", String(b.w + 2 * pad));
  el.setAttribute("height", String(b.h + 2 * pad));
}

/** `px` is image px per screen px, so frame padding and handles keep their screen size at any fit. */
export function paintSelection(svg: SVGSVGElement, s: OverlayState, u: number, px: number) {
  const [marquee, group] = svg.children;
  const [frame, handles] = group.children;
  place(marquee, s.marquee ?? null, 0);
  group.setAttribute("transform", `translate(${s.dx ?? 0} ${s.dy ?? 0})`);
  place(frame, selectionFrame(s.marks, u), FRAME_PAD_PX * px);
  paintHandles(handles, s.marks.length === 1 ? markHandles(s.marks[0], u) : [], px);
}

/** Crop tool only: the image outside `crop` dimmed, a frame and its eight handles. Null hides it. */
export function paintCrop(svg: SVGSVGElement, crop: Box | null, nat: { w: number; h: number }, px: number) {
  const g = svg.children[2];
  if (!crop) return g.setAttribute("display", "none");
  g.removeAttribute("display");
  const [dim, frame, handles] = g.children;
  // Around the grown canvas too, or the evenodd fill would dim the canvas the crop added.
  const o = unionBox([{ x: 0, y: 0, ...nat }, crop]) ?? crop;
  dim.setAttribute("d", `M${o.x} ${o.y}h${o.w}v${o.h}h${-o.w}Z M${crop.x} ${crop.y}h${crop.w}v${crop.h}h${-crop.w}Z`);
  place(frame, crop, 0);
  paintHandles(handles, boxHandles(crop), px);
}

function paintHandles(handles: Element, hs: readonly Handle[], px: number) {
  while (handles.childElementCount < hs.length) {
    const r = handles.appendChild(document.createElementNS(SVG_NS, "rect"));
    r.setAttribute("class", HANDLE_CLASS);
    r.setAttribute("vector-effect", "non-scaling-stroke");
    r.setAttribute("stroke-width", "1.5");
  }
  const half = (HANDLE_PX / 2) * px;
  Array.from(handles.children).forEach((el, i) => {
    const h = hs[i];
    place(el, h ? { x: h.x - half, y: h.y - half, w: 2 * half, h: 2 * half } : null, 0);
    // Point handles are round, box handles square.
    if (h) el.setAttribute("rx", String(h.id === "box" ? half / 3 : half));
  });
}
