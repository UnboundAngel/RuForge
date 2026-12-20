import { useMemo } from "react";
import type { InkPen } from "./useInkPen";
import { PEN_START, TRACK, WORD_BOX, welcomeWordPath } from "./welcomeInkPaths";

/** The pen's whole drawing: the faint map, "welcome", the written track and the nib with its status. */
export function WelcomeInk({ pen, mapShown, carry, busy }: {
  pen: InkPen;
  mapShown: boolean;
  carry: string;
  busy: boolean;
}) {
  const word = useMemo(() => welcomeWordPath(), []);
  return (
    <svg className="rf-welcome-ink" viewBox="0 0 1280 800" data-busy={busy || undefined} aria-hidden>
      <path className="rf-welcome-map" data-shown={mapShown || undefined} d={TRACK.join(" ")} />
      <g transform={`translate(${WORD_BOX.x} ${WORD_BOX.y}) scale(${WORD_BOX.scale})`}>
        <path
          ref={(el) => {
            pen.strokes.current.word = el;
          }}
          className="rf-welcome-stroke rf-welcome-stroke--word"
          d={word}
        />
      </g>
      {TRACK.map((d, i) => (
        <path
          key={d}
          ref={(el) => {
            pen.strokes.current.track[i] = el;
          }}
          className="rf-welcome-stroke"
          d={d}
        />
      ))}
      {/* The pen moves this transform itself each frame; React sets it once and never again. */}
      <g ref={pen.pen} transform={PEN_START}>
        <circle className="rf-welcome-nib-ring" r="9" />
        <circle className="rf-welcome-nib" r="4.5" />
        <text className="rf-welcome-carry" x="14" y="-12">
          {carry}
        </text>
      </g>
    </svg>
  );
}
