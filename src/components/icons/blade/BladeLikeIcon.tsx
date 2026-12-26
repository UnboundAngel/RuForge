import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { makePour } from "./bladeLike";
import { clamp } from "./bladeMotion";

/** The like heart. It pours only when `liked` changes while mounted, so key it by track. */
export function LikeIcon({ liked, size = 17 }: { liked: boolean; size?: number }) {
  const reduceMotion = useReducedMotion();
  const svg = useRef<SVGSVGElement>(null);
  const [pour] = useState(() => makePour(liked));
  const frame = useRef(0);

  useLayoutEffect(() => {
    const paint = () => {
      const { sparks, heart, transform, rule } = pour.frame();
      const paths = svg.current!.querySelectorAll("path");
      [...sparks, ...heart].forEach(([d, fill], i) => {
        paths[i].setAttribute("d", d);
        paths[i].style.fill = fill;
      });
      paths[sparks.length].setAttribute("fill-rule", rule);
      svg.current!.querySelector("g")!.setAttribute("transform", transform);
    };
    if (reduceMotion) {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
      pour.set(liked, true);
    } else if (pour.liked !== liked) {
      pour.set(liked, false);
      if (!frame.current) {
        let then = performance.now();
        const turn = (now: number) => {
          const done = pour.run(clamp((now - then) / 1000, 0, 0.05));
          then = now;
          paint();
          frame.current = done ? 0 : requestAnimationFrame(turn);
        };
        frame.current = requestAnimationFrame(turn);
      }
    }
    paint();
  }, [liked, reduceMotion, pour]);

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    },
    [],
  );

  return (
    <svg ref={svg} viewBox="0 0 24 24" width={size} height={size} className="shrink-0 overflow-visible" aria-hidden>
      <path />
      <path />
      <path />
      <path />
      <g>
        <path />
        <path />
        <path />
        <path />
        <path />
        <path />
      </g>
    </svg>
  );
}
