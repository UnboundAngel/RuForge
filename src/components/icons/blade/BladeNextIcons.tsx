import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { Glyph } from "./BladeControlIcons";
import { clamp } from "./bladeMotion";
import { clock, drawBell, drawBin, drawQueue, drawRecent, drawShut, drawSide, spring, type Mover } from "./bladeNext";

/** Movers that live as long as the icon. `wake` paints now, then every frame until they all settle. */
function useMovers<M extends Record<string, Mover>>(make: () => M, paint: (m: M) => void) {
  const [movers] = useState(make);
  const [draw] = useState(() => paint);
  const reduceMotion = useReducedMotion();
  const frame = useRef(0);

  const wake = useCallback(() => {
    const all: Mover[] = Object.values(movers);
    if (reduceMotion) {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      for (const s of all) Object.assign(s, { x: s.to, v: 0 });
    } else if (!frame.current) {
      let then = performance.now();
      const turn = (now: number) => {
        const dt = clamp((now - then) / 1000, 0, 0.05);
        then = now;
        const still = all.map((s) => s.run(dt)).every(Boolean);
        draw(movers);
        frame.current = still ? 0 : requestAnimationFrame(turn);
      };
      frame.current = requestAnimationFrame(turn);
    }
    draw(movers);
  }, [movers, draw, reduceMotion]);

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    },
    [],
  );

  return [movers, wake] as const;
}

/** An icon drawn as a single path. */
function useOnePath<M extends Record<string, Mover>>(make: () => M, draw: (m: M) => string) {
  const path = useRef<SVGPathElement>(null);
  const [m, wake] = useMovers(make, (m) => path.current?.setAttribute("d", draw(m)));
  const [first] = useState(() => draw(m));
  return [m, wake, <path key="d" ref={path} d={first} />] as const;
}

export function CreateIcon({ open, size = 20 }: { open: boolean; size?: number }) {
  const [m, wake, path] = useOnePath(
    () => ({ shut: spring(+open, 19, 0.74) }),
    (m) => drawShut(m.shut.x),
  );
  useLayoutEffect(() => {
    m.shut.to = +open;
    wake();
  }, [open, m, wake]);
  return <Glyph size={size}>{path}</Glyph>;
}

const unread = (count: number) => (count > 99 ? "99+" : count ? String(count) : "");

export function BellIcon({ count, open = false, size = 18 }: { count: number; open?: boolean; size?: number }) {
  const id = useId();
  const body = useRef<SVGPathElement>(null);
  const mouth = useRef<SVGPathElement>(null);
  const number = useRef<SVGTextElement>(null);
  const clapper = useRef<SVGPathElement>(null);
  const [labels] = useState(() => [{ text: unread(count), ring: false }]);
  const draw = (m: Record<"told" | "knock" | "lid" | "sound", Mover>) =>
    drawBell(m.told.x, labels, m.knock.x, m.lid.x, m.sound.x);
  const [m, wake] = useMovers(
    () => {
      const knock = spring(0, 36, 0.3);
      const sound = clock(0, 2.4);
      const told = clock(0, 2, (was, now) => {
        const hit = Math.floor(now - 0.36);
        if (hit > Math.floor(was - 0.36) && labels[hit + 1]?.ring) {
          knock.v += 58;
          sound.to++;
        }
      });
      return { told, knock, lid: spring(+open, 20, 0.7), sound };
    },
    (m) => {
      const q = draw(m);
      body.current?.setAttribute("d", q.d);
      mouth.current?.setAttribute("d", q.mouth);
      clapper.current?.setAttribute("d", q.clapper);
      number.current?.setAttribute("y", q.textY);
      number.current?.setAttribute("font-size", String(q.textSize));
      if (number.current) number.current.textContent = q.text;
    },
  );
  const [first] = useState(() => draw(m));
  const seen = useRef(count);
  useLayoutEffect(() => {
    const rose = count > seen.current;
    seen.current = count;
    const text = unread(count);
    if (text !== labels[labels.length - 1].text || (rose && text === "99+")) {
      if (m.told.x === m.told.to) {
        labels.splice(0, labels.length - 1);
        m.told.x = m.told.to = 0;
      }
      labels.push({ text, ring: rose });
      m.told.to++;
    }
    m.lid.to = +open;
    wake();
  }, [count, open, labels, m, wake]);
  return (
    <Glyph size={size}>
      <path ref={body} d={first.d} />
      <clipPath id={id}>
        <path ref={mouth} d={first.mouth} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <path ref={clapper} d={first.clapper} />
        <text ref={number} x={12} y={first.textY} fontSize={first.textSize} fontWeight={700} textAnchor="middle" className="select-none tabular-nums">
          {first.text}
        </text>
      </g>
    </Glyph>
  );
}

export function QueueIcon({ open = false, added = 0, size = 18 }: { open?: boolean; added?: number; size?: number }) {
  const rows = useRef<SVGPathElement>(null);
  const hot = useRef<SVGPathElement>(null);
  const [m, wake] = useMovers(
    () => ({ drawn: spring(+open, 18, 0.78), songs: clock(0, 2.3) }),
    (m) => {
      const q = drawQueue(m.drawn.x, m.songs.x);
      rows.current?.setAttribute("d", q.d);
      hot.current?.setAttribute("d", q.hot);
      if (hot.current) hot.current.style.fill = q.fill;
    },
  );
  const [first] = useState(() => drawQueue(m.drawn.x, m.songs.x));
  const seen = useRef(added);
  useLayoutEffect(() => {
    if (added > seen.current) m.songs.to++;
    seen.current = added;
    m.drawn.to = +open;
    wake();
  }, [open, added, m, wake]);
  return (
    <Glyph size={size}>
      <path ref={rows} d={first.d} />
      <path ref={hot} d={first.hot} />
    </Glyph>
  );
}

export function RecentlyDeletedIcon({ count, size = 18 }: { count: number; size?: number }) {
  const [m, wake, path] = useOnePath(
    () => ({ binned: clock(count ? 1 : 0, 1.7), arrow: spring(0, 30) }),
    (m) => drawBin(m.binned.x, m.arrow.x),
  );
  const seen = useRef(count);
  useLayoutEffect(() => {
    const by = Math.sign(count - seen.current);
    if (by) {
      const { binned, arrow } = m;
      /* Any settled count above zero draws the same, so the start can move to leave room for one step. */
      if (binned.x === binned.to) binned.x = binned.to = by > 0 ? +(seen.current > 0) : count ? 2 : 1;
      binned.to = count ? Math.max(1, binned.to + by) : 0;
      arrow.to = +(by < 0);
    }
    seen.current = count;
    wake();
  }, [count, m, wake]);
  return <Glyph size={size}>{path}</Glyph>;
}

/* The open and close buttons are two components that swap places, so the next one carries on from the last frame. */
let lastSide: { x: number; v: number } | undefined;

export function RightPanelIcon({ open, size = 18 }: { open: boolean; size?: number }) {
  const [m, wake, path] = useOnePath(
    () => ({ aside: Object.assign(spring(+open, 18, 0.8), lastSide) }),
    ({ aside }) => {
      lastSide = { x: aside.x, v: aside.v };
      return drawSide(aside.x, aside.v);
    },
  );
  useLayoutEffect(() => {
    m.aside.to = +open;
    wake();
  }, [open, m, wake]);
  return <Glyph size={size}>{path}</Glyph>;
}

export function RecentIcon({ selected = false, size = 18 }: { selected?: boolean; size?: number }) {
  const id = useId();
  const hands = useRef<SVGPathElement>(null);
  const slivers = useRef<SVGPathElement>(null);
  const [m, wake] = useMovers(
    () => ({ picks: clock(0, 2) }),
    (m) => {
      const q = drawRecent(m.picks.x);
      hands.current?.setAttribute("d", q.hands);
      slivers.current?.setAttribute("d", q.slivers);
    },
  );
  const [first] = useState(() => drawRecent(0));
  const was = useRef(selected);
  useLayoutEffect(() => {
    if (selected && !was.current) m.picks.to++;
    was.current = selected;
    wake();
  }, [selected, m, wake]);
  return (
    <Glyph size={size}>
      <mask id={id} maskUnits="userSpaceOnUse" x={-2} y={-2} width={28} height={28}>
        <path d="M-2-2h28v28h-28z" fill="#fff" />
        <path ref={hands} d={first.hands} fill="none" stroke="#000" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" />
      </mask>
      <path d={first.disc} mask={`url(#${id})`} />
      <path ref={slivers} d={first.slivers} />
    </Glyph>
  );
}
