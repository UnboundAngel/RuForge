'use client';

import { useLayoutEffect, useRef, useState } from 'react';

/** Trunk x and where the curls end, in px from the list's left edge; the titles start past END. */
const X = 4;
const END = 35;
/** Length of the curl that leaves the first part and the one that closes into the last. */
const CURL = 16;

function loopAt(y: number, r: number): string {
  return ` L${X} ${y - r * 1.3}`
    + ` C${X} ${y + r * 0.2} ${X + r * 2.3} ${y + r * 1.1} ${X + r * 2.3} ${y}`
    + ` C${X + r * 2.3} ${y - r * 1.1} ${X} ${y - r * 0.9} ${X} ${y + r * 1.3}`;
}

/** One unbroken line: out of the first part, a cursive loop at each part between, a curl into the last. */
export function partsTreePath(ys: number[]): string {
  if (ys.length === 0) return '';
  const first = ys[0];
  const last = ys[ys.length - 1];
  if (ys.length === 1) return `M${X + 20} ${first} L${END} ${first}`;
  // Loops shrink on tight rows so each keeps a stretch of plain trunk above and below.
  const gap = Math.min(...ys.slice(1).map((y, i) => y - ys[i]));
  const r = Math.max(7, Math.min(11, gap * 0.26));
  let d = `M${END} ${first} L${X + 20} ${first} C${X + 7} ${first} ${X} ${first + 5} ${X} ${first + CURL}`;
  for (const y of ys.slice(1, -1)) d += loopAt(y, r);
  return `${d} L${X} ${last - CURL} C${X} ${last - 5} ${X + 7} ${last} ${X + 20} ${last} L${END} ${last}`;
}

/** Draws the parts tree over the list that follows it, re-measured whenever the list reflows (wrapping titles, resize). */
export function PartsTreeLine() {
  const [d, setD] = useState('');
  const svgRef = useRef<SVGSVGElement>(null);
  const frame = useRef(0);

  useLayoutEffect(() => {
    const list = svgRef.current?.nextElementSibling;
    if (!list) return;
    const measure = () => {
      // A hidden lane measures all zeros; keep the last line so it is already right when the lane shows again.
      if (!list.getClientRects().length) return;
      // offsetTop ignores the panel's collapse, so the line is right before the tray opens.
      const ys = [...list.children].map((li) => {
        const el = li as HTMLElement;
        return el.offsetTop + el.offsetHeight / 2;
      });
      setD(partsTreePath(ys));
    };
    measure();
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(measure);
    });
    observer.observe(list);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, []);

  return (
    <svg ref={svgRef} className="rf-parts-line" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
