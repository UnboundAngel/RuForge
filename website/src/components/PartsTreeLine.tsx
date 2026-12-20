'use client';

import { useLayoutEffect, useRef, useState } from 'react';

/** Trunk x and where the curls end, in px from the list's left edge; the titles start past END. */
const X = 4;
const END = 35;
/** Length of the curl that leaves the first part and the one that closes into the last. */
const CURL = 16;

/** Nested branches, from the parent's label: where the tick starts under it, the stem's x, the loop size beside each part, the arrow arm. Sized for the trunk's 4px pen so loops stay open. */
const DROP = 16;
const TICK = 4;
const STEM = 10;
const LOOP = 8;
const ARM = 7.5;
/** Straight stretch of stem into the arrow head; the head's arms sit at 45 degrees, a 90 degree head. */
const RUN = 7;

/** A row's anchor on the line, where its title starts, and how far it is stepped in; nested rows hang off the nearest row above that is not. */
interface Row {
  y: number;
  x: number;
  indent: number;
  /** Where the branch's closing arrow lands: the second text line, or the first when the part fits on one. */
  tail: number;
}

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

/** A tick under the parent's label, a small loop beside each part's first line, a bowed stem between, and an open arrow into the last part's second line. */
function branchPath(parent: Row, children: Row[]): string {
  const x = parent.x + STEM;
  const tip = x + LOOP * 2;
  const { tail } = children[children.length - 1];
  // A one-line last part has no second line, so the stem skips its loop and runs straight into the arrow.
  const ys = children.map((row) => row.y).filter((y, i) => i < children.length - 1 || tail > y);
  // Each stroke meets its loop from the upper left, so the pen runs on into the "e" without a corner.
  const into = (fx: number, fy: number, y: number, bow: number, pull = 0.4) => {
    const ey = y + LOOP * 0.9;
    return ` C${fx - bow} ${fy + (ey - fy) * pull} ${x - LOOP * 0.8} ${ey - LOOP * 1.2} ${x} ${ey}`
      + ` C${x + LOOP * 0.8} ${y + LOOP * 1.6} ${tip} ${y + LOOP} ${tip} ${y}`
      + ` C${tip} ${y - LOOP * 1.4} ${x - LOOP * 0.1} ${y - LOOP * 1.3} ${x} ${y + LOOP * 1.6}`;
  };
  const top = parent.y + DROP;
  let d = ` M${parent.x + TICK} ${top}${ys.length ? into(parent.x + TICK, top, ys[0], 0, 0.8) : ''}`;
  for (let i = 1; i < ys.length; i++) {
    const from = ys[i - 1] + LOOP * 1.6;
    d += into(x, from, ys[i], Math.min(11, (ys[i] - from) * 0.15));
  }
  const [sx, leave] = ys.length ? [x - 1, ys[ys.length - 1] + LOOP * 1.6] : [parent.x + TICK, top];
  // The stem levels out into a straight run before the head, so the head reads as its own mark and not part of the bend.
  const bend = tip - RUN;
  return `${d} C${sx} ${leave + (tail - leave) * 0.6} ${bend - LOOP} ${tail} ${bend} ${tail} L${tip} ${tail} M${tip - ARM} ${tail - ARM} L${tip} ${tail} L${tip - ARM} ${tail + ARM}`;
}

/** The main line through the parts that are not nested, plus a branch for each run of nested parts. */
export function partsTreeLines(rows: Row[]): { trunk: string; branches: string } {
  const groups: { row: Row; children: Row[] }[] = [];
  for (const row of rows) {
    if (row.indent && groups.length) groups[groups.length - 1].children.push(row);
    else groups.push({ row, children: [] });
  }
  return {
    trunk: partsTreePath(groups.map((group) => group.row.y)),
    branches: groups.reduce((d, group) => (group.children.length ? d + branchPath(group.row, group.children) : d), ''),
  };
}

/** A row that aligns its content to the top anchors on its title's first line, so a wrapped part loops where it starts. */
function measureRow(li: HTMLElement): Row {
  const title = li.querySelector<HTMLElement>('.rf-parts-title');
  const x = title?.offsetLeft ?? li.offsetLeft;
  if (!title || getComputedStyle(li).alignItems !== 'start') {
    const y = li.offsetTop + li.offsetHeight / 2;
    return { y, x, indent: li.offsetLeft, tail: y };
  }
  const line = parseFloat(getComputedStyle(title).lineHeight);
  const y = title.offsetTop + line / 2;
  return { y, x, indent: li.offsetLeft, tail: title.offsetHeight > line * 1.5 ? y + line : y };
}

/** Draws the parts tree over the list that follows it, re-measured whenever the list reflows (wrapping titles, resize). */
export function PartsTreeLine() {
  const [d, setD] = useState({ trunk: '', branches: '' });
  const svgRef = useRef<SVGSVGElement>(null);
  const frame = useRef(0);

  useLayoutEffect(() => {
    const list = svgRef.current?.nextElementSibling;
    if (!list) return;
    const measure = () => {
      // A hidden lane measures all zeros; keep the last line so it is already right when the lane shows again.
      if (!list.getClientRects().length) return;
      // offsetTop ignores the panel's collapse, so the line is right before the tray opens.
      setD(partsTreeLines([...list.children].map((li) => measureRow(li as HTMLElement))));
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
      <path d={d.trunk} />
      <path d={d.branches} />
    </svg>
  );
}
