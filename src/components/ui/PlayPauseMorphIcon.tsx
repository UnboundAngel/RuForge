import { useEffect, useRef, useState } from "react";
// The phone companion bundles this file too, and it has neither the `@/` alias nor Tailwind.
import { drawPlay } from "../icons/blade/bladeControls";
import { useBladeSprings, type SpringTuning } from "../icons/blade/bladeMotion";

type Props = {
  playing: boolean;
  size?: number;
  className?: string;
};

/** The morph, then the press. */
const SPRINGS: SpringTuning[] = [[21, 0.62], [34, 0.8]];

// The `d` attribute is written each frame: WebKitGTK has no CSS `d` property, so a
// `style={{ d: path() }}` morph left every glyph empty on Linux.
export function PlayPauseMorphIcon({ playing, size = 24, className }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const path = useRef<SVGPathElement>(null);
  const shut = useRef(0);
  const [held, setHeld] = useState(false);
  const [first] = useState(() => drawPlay(playing ? 1 : 0, 0).d);
  const kick = useBladeSprings([playing ? 1 : 0, held ? 1 : 0], SPRINGS, ([p, k]) => {
    const { d, transform } = drawPlay(p, k);
    shut.current = k;
    path.current?.setAttribute("d", d);
    path.current?.setAttribute("transform", transform);
  });

  useEffect(() => {
    const button = svg.current?.closest("button");
    if (!button) return;
    const listeners = new AbortController();
    const { signal } = listeners;
    const release = () => setHeld(false);
    button.addEventListener("pointerdown", (e) => e.button === 0 && setHeld(true), { signal });
    button.addEventListener("pointerleave", release, { signal });
    button.addEventListener("pointercancel", release, { signal });
    button.addEventListener(
      "click",
      () => {
        // A key or a very short tap still lands.
        if (shut.current < 0.5) kick(1, 30);
        release();
      },
      { signal },
    );
    return () => listeners.abort();
  }, [kick]);

  return (
    <svg
      ref={svg}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      style={{ flexShrink: 0, overflow: "visible" }}
      aria-hidden
    >
      <path
        ref={path}
        d={first}
        fill="currentColor"
        stroke="currentColor"
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
    </svg>
  );
}
