import { useEffect, useId, useRef, useState, type Ref, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { drawFull, drawShuffle, drawSkip } from "./bladeControls";
import { useBladeSprings, type SpringTuning } from "./bladeMotion";
import { drawVolume } from "./bladeVolume";

type Props = { size?: number; className?: string };

const SHUFFLE: SpringTuning[] = [[17, 0.8]];
const SKIP: SpringTuning[] = [[15, 1]];
const FULL: SpringTuning[] = [[17, 0.8]];
const VOLUME: SpringTuning[] = [[34, 1], [17, 0.85]];

export function Glyph({ size = 16, className, children, ref }: Props & { ref?: Ref<SVGSVGElement>; children: ReactNode }) {
  return (
    <svg
      ref={ref}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={cn("shrink-0 overflow-visible", className)}
      aria-hidden
    >
      {children}
    </svg>
  );
}

export function ShuffleIcon({ on, ...rest }: Props & { on: boolean }) {
  const id = useId();
  const hole = useRef<SVGPathElement>(null);
  const over = useRef<SVGPathElement>(null);
  const under = useRef<SVGPathElement>(null);
  const [first] = useState(() => drawShuffle(on ? 1 : 0));
  useBladeSprings([on ? 1 : 0], SHUFFLE, ([p]) => {
    const d = drawShuffle(p);
    hole.current?.setAttribute("d", d.over);
    over.current?.setAttribute("d", d.over);
    under.current?.setAttribute("d", d.under);
  });
  return (
    <Glyph {...rest}>
      <mask id={id} maskUnits="userSpaceOnUse" x={-2} y={-2} width={28} height={28}>
        <path d="M-2-2h28v28h-28z" fill="#fff" />
        <path ref={hole} d={first.over} fill="#000" stroke="#000" strokeWidth={3.06} />
      </mask>
      <path ref={over} d={first.over} />
      <path ref={under} d={first.under} mask={`url(#${id})`} />
    </Glyph>
  );
}

/** Plays on a press of the button around it: only the press knows which way the track moved, so a track
 *  that ends by itself never moves either icon. */
export function SkipIcon({ back = false, ...rest }: Props & { back?: boolean }) {
  const svg = useRef<SVGSVGElement>(null);
  const path = useRef<SVGPathElement>(null);
  const [plays, setPlays] = useState(0);
  const [first] = useState(() => drawSkip(0, back));
  useBladeSprings([plays], SKIP, ([x]) => path.current?.setAttribute("d", drawSkip(x, back)));
  useEffect(() => {
    const button = svg.current?.closest("button");
    const play = () => setPlays((n) => n + 1);
    button?.addEventListener("click", play);
    return () => button?.removeEventListener("click", play);
  }, []);
  return (
    <Glyph ref={svg} {...rest}>
      <path ref={path} d={first} />
    </Glyph>
  );
}

export function FullscreenIcon({ full, ...rest }: Props & { full: boolean }) {
  const path = useRef<SVGPathElement>(null);
  const [first] = useState(() => drawFull(full ? 1 : 0));
  useBladeSprings([full ? 1 : 0], FULL, ([p]) => path.current?.setAttribute("d", drawFull(p)));
  return (
    <Glyph {...rest}>
      <path ref={path} d={first} />
    </Glyph>
  );
}

/** `level` is 0 to 1 and stays where it is while muted, so unmuting grows the same waves back. */
export function VolumeIcon({ level, muted = false, ...rest }: Props & { level: number; muted?: boolean }) {
  const path = useRef<SVGPathElement>(null);
  const [first] = useState(() => drawVolume(level, muted ? 1 : 0));
  useBladeSprings([level, muted ? 1 : 0], VOLUME, ([l, m]) => path.current?.setAttribute("d", drawVolume(l, m)));
  return (
    <Glyph {...rest}>
      <path ref={path} d={first} />
    </Glyph>
  );
}
