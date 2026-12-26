import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { OVERLAY_EASE } from "@/lib/overlayMotion";
import { BladeIcon } from "@/components/icons/blade/BladeIcon";
import { fix, mix } from "@/components/icons/blade/bladeMotion";
import { DownloadThumbStack } from "./DownloadThumbStack";
import { glyphPaths, introFrame, loadingFrame, outroFrame, SPINNER_PATH } from "./downloadGlyphMotion";
import { glyphMoving, initialGlyph, stepGlyph, type GlyphInput, type GlyphState } from "./downloadGlyphPhase";

const SIZE = 40;
const THUMB = 33;
const THUMB_AT = (SIZE - THUMB) / 2;

type Props = GlyphInput & {
  /** No bytes yet: the faint ring carries a spinner. */
  waiting: boolean;
  thumbnail: string | null;
  stack: string[] | null;
  /** The plain button content, shown whenever nothing is downloading. */
  children: ReactNode;
};

function frameOf(s: GlyphState) {
  if (s.phase === "intro" || s.phase === "undo") return introFrame(s.t);
  if (s.phase === "outro") return outroFrame(s.t, s.won ? 1 : 0);
  return loadingFrame(s.shown);
}

function useGlyphPainter(input: GlyphInput & { waiting: boolean }) {
  const els = useRef<Record<string, Element | null>>({});
  const state = useRef<GlyphState | null>(null);
  const latest = useRef(input);
  const frame = useRef(0);
  const then = useRef(0);

  const paint = useCallback(() => {
    const s = state.current;
    if (!s) return;
    const { hidden, waiting } = latest.current;
    const part = (name: string) => els.current[name] as SVGElement | HTMLElement | null | undefined;
    const rest = hidden || s.phase === "rest";
    const show = (name: string, on: boolean) => part(name)?.style.setProperty("visibility", on ? "visible" : "hidden");
    show("plain", rest);
    show("glyph", !rest);
    show("stack", !rest);
    if (rest) return;
    const q = frameOf(s);
    const spinning = waiting && s.phase === "loading";
    const d = glyphPaths(q);
    const color = `color-mix(in srgb, var(--accent) ${fix(q.warm * 100)}%, currentColor)`;
    for (const name of ["base", "fill", "arrow"] as const) {
      part(name)?.setAttribute("d", name === "fill" && spinning ? "" : d[name]);
      part(name)?.style.setProperty("fill", color);
      if (name !== "arrow") part(name)?.style.setProperty("stroke", color);
    }
    part("base")?.style.setProperty("opacity", fix(q.faint));
    part("spinner")?.style.setProperty("display", spinning ? "inline" : "none");
    part("clip")?.setAttribute("cy", fix(q.picY));
    part("clip")?.setAttribute("r", fix(Math.max(0, q.pic * (THUMB / 2))));
    const z = mix(1.35, 1, q.pic);
    part("pic")?.setAttribute("transform", `translate(${fix(20 - 20 * z)} ${fix(q.picY - 20 * z)}) scale(${fix(z)})`);
    const stack = part("stack");
    stack?.style.setProperty("transform", `translateY(${fix(q.picY - 20)}px) scale(${fix(q.pic)})`);
    stack?.style.setProperty("opacity", fix(q.pic));
  }, []);

  // Steps only inside a frame: a finishing download passes through a commit that looks cancelled.
  const tick = useCallback(
    function tick(now: number) {
      const s = state.current;
      if (!s) return;
      const dt = then.current ? Math.min(0.05, Math.max(0, now - then.current) / 1000) : 0;
      const next = stepGlyph(s, latest.current, dt);
      state.current = next;
      paint();
      const more = glyphMoving(next, latest.current);
      then.current = more ? now : 0;
      frame.current = more ? requestAnimationFrame(tick) : 0;
    },
    [paint],
  );

  useLayoutEffect(() => {
    latest.current = input;
    state.current ??= initialGlyph(input);
    paint();
    if (!frame.current) frame.current = requestAnimationFrame(tick);
  });
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    },
    [],
  );

  return useCallback(
    (name: string) => (el: Element | null) => {
      els.current[name] = el;
    },
    [],
  );
}

/** The inside of the rail download button: the plain icon, and the animation that grows out of it. */
export function DownloadRailGlyph({ waiting, thumbnail, stack, children, ...input }: Props) {
  const clipId = useId();
  const reduce = useReducedMotion() ?? false;
  const ref = useGlyphPainter({ ...input, waiting });
  // The ending still shows the picture of the download that has just left the queue.
  const [held, setHeld] = useState({ thumbnail, stack });
  if (input.work && (held.thumbnail !== thumbnail || held.stack !== stack)) setHeld({ thumbnail, stack });

  return (
    <>
      <span ref={ref("plain")} className="absolute inset-0 flex items-center justify-center">
        {children}
      </span>
      {held.stack?.length ? (
        <span ref={ref("stack")} className="absolute">
          <DownloadThumbStack srcs={held.stack} size={THUMB} />
        </span>
      ) : null}
      <svg
        ref={ref("glyph")}
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="pointer-events-none absolute overflow-visible"
        aria-hidden
      >
        <defs>
          <clipPath id={clipId}>
            <circle ref={ref("clip")} cx={SIZE / 2} />
          </clipPath>
        </defs>
        {held.stack?.length ? null : (
          <g clipPath={`url(#${clipId})`}>
            <g ref={ref("pic")}>
              <rect x={THUMB_AT} y={THUMB_AT} width={THUMB} height={THUMB} fill="var(--rf-surface-deep)" />
              <BladeIcon name="download" size={14} x={13} y={13} className="text-stone-400" />
              <AnimatePresence initial={false}>
                {held.thumbnail ? (
                  <motion.image
                    key={held.thumbnail}
                    href={held.thumbnail}
                    x={THUMB_AT}
                    y={THUMB_AT}
                    width={THUMB}
                    height={THUMB}
                    preserveAspectRatio="xMidYMid slice"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    // Stays solid under the next picture until that one has faded in.
                    exit={{ opacity: 0, transition: { duration: 0, delay: reduce ? 0 : 0.22 } }}
                    transition={{ duration: reduce ? 0 : 0.22, ease: OVERLAY_EASE }}
                  />
                ) : null}
              </AnimatePresence>
            </g>
          </g>
        )}
        <g strokeWidth={0.7} strokeLinejoin="round">
          <path ref={ref("base")} />
          <path ref={ref("fill")} />
          <path ref={ref("arrow")} />
          <path
            ref={ref("spinner")}
            d={SPINNER_PATH}
            fill="var(--accent)"
            stroke="var(--accent)"
            className="origin-[20px_20px] animate-spin motion-reduce:animate-none"
          />
        </g>
      </svg>
    </>
  );
}
