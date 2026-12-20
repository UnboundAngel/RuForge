import type { ReactNode } from "react";
import { useReducedMotion } from "motion/react";

/** What is happening on a step, each with its own little doodle. */
export type SketchKind = "waiting" | "starting" | "downloading" | "checking" | "unpacking" | "done";

/** One pen stroke that writes itself in when the doodle appears. */
function Ink({ d }: { d: string }) {
  return <path className="rf-doodle-ink" d={d} pathLength={1} />;
}

/**
 * Hand-drawn on a 16 grid, a little off true on purpose. Ink writes in once; the parts with their own class then move
 * on a slow loop (inkSteps.css), so a step that is working keeps something going and a step that isn't holds still.
 */
const DOODLES: Record<SketchKind, ReactNode> = {
  // Your turn: a loose ring drawn once around the spot, then still.
  waiting: <Ink d="M8.3 3.4 C11.2 3.2 13 5.4 12.8 8.2 C12.6 11 10.4 12.9 7.8 12.8 C5 12.6 3.2 10.6 3.3 7.9 C3.5 5.4 5.3 3.6 8.6 3.7" />,
  // Winding up: a scribbled coil turning slowly.
  starting: (
    <g className="rf-doodle-spin">
      <Ink d="M8 8 C8.6 7.6 9.2 8.4 8.6 9 C7.8 9.8 6.6 9 6.8 7.8 C7 6.2 9 5.8 10.1 6.8 C11.6 8.1 10.9 10.6 9 11.2 C6.8 11.9 4.7 10.4 4.7 8.1 C4.7 5.4 7.4 3.9 9.8 4.6" />
    </g>
  ),
  // Coming down: a cloud with drops falling out of it, one after another.
  downloading: (
    <>
      <Ink d="M3.2 9.4 C1.6 9.2 1.7 6.7 3.5 6.7 C3.6 4.5 6.2 3.5 7.6 5.1 C8.5 3.3 11.6 3.5 11.9 5.8 C13.9 5.7 14.6 8.5 12.7 9.3 C9.6 9.7 6.4 9.6 3.2 9.4" />
      <path className="rf-doodle-drop" d="M5.4 11.2 C5.3 11.8 5.3 12.3 5.2 12.8" />
      <path className="rf-doodle-drop" d="M8.3 11.4 C8.2 12 8.2 12.5 8.1 13" />
      <path className="rf-doodle-drop" d="M11 11.2 C10.9 11.8 10.9 12.3 10.8 12.8" />
    </>
  ),
  // Having a good look: an eye glancing side to side, blinking now and then.
  checking: (
    <g className="rf-doodle-blink">
      <Ink d="M1.8 8.2 C4 4.6 11.9 4.5 14.2 8 C12 11.6 4.1 11.7 1.8 8.2" />
      <g className="rf-doodle-look">
        <Ink d="M8.9 7 C10 7.3 10 9 8.7 9.1 C7.5 9.2 7.2 7.5 8.3 7.1" />
      </g>
    </g>
  ),
  // Opening up: a box whose flaps flick open as a little spark pops out.
  unpacking: (
    <>
      <Ink d="M3 8.2 C3.1 10.3 3 12.3 3.1 14 C6.4 14.2 9.7 14.1 12.9 14 C13 12 12.9 10.1 12.9 8.1 C9.6 8 6.3 8.2 3 8.2" />
      <g className="rf-doodle-flap-l">
        <Ink d="M3 8.2 C2.3 7.2 1.7 6.3 1.1 5.4" />
      </g>
      <g className="rf-doodle-flap-r">
        <Ink d="M12.9 8.1 C13.6 7.1 14.3 6.2 14.9 5.3" />
      </g>
      <g className="rf-doodle-pop">
        <path d="M8.1 3 C8 4 8 5 7.9 6.1 M6.4 4.6 C7.4 4.5 8.5 4.6 9.6 4.5" />
      </g>
    </>
  ),
  done: <Ink d="M3.4 8.7 C4.6 9.8 5.7 11 6.8 12.2 C8.6 9.4 10.6 6.6 12.9 3.9" />,
};

/** A little hand-drawn animation for what a step is doing. `still` shows it already drawn, with nothing moving. */
export function StepSketch({ kind, still = false, size = 16 }: { kind: SketchKind; still?: boolean; size?: number }) {
  const reduce = useReducedMotion() ?? false;
  return (
    <svg
      className="rf-doodle"
      data-still={still || reduce || undefined}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      aria-hidden
    >
      {DOODLES[kind]}
    </svg>
  );
}
