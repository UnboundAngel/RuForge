import { AnimatePresence, m } from "motion/react";
import { FADE_IN, FADE_OUT } from "../motion";
import { PlayPauseMorphIcon } from "./icons";
import "./bufferRing.css";

type Playback = { paused: boolean; buffering: boolean };

export function playLabel({ paused, buffering }: Playback) {
  if (buffering) return "Loading";
  return paused ? "Play" : "Pause";
}

/** Play button contents: the icon holds Pause while loading so the ring reads as "on its way", not "stopped". */
export function PlayFace({ paused, buffering, icon, ring }: Playback & { icon: number; ring: number }) {
  return (
    <>
      <PlayPauseMorphIcon playing={!paused || buffering} size={icon} />
      <BufferRing show={buffering} size={ring} />
    </>
  );
}

/** Spins around the play button while a track is fetched from the PC or stalls for data. */
function BufferRing({ show, size }: { show: boolean; size: number }) {
  return (
    <AnimatePresence initial={false}>
      {show ? (
        <m.svg
          key="ring"
          className="ph-buffer-ring"
          width={size}
          height={size}
          viewBox="0 0 48 48"
          aria-hidden
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: FADE_IN }}
          exit={{ opacity: 0, transition: FADE_OUT }}
        >
          <circle cx="24" cy="24" r="22" pathLength="100" />
        </m.svg>
      ) : null}
    </AnimatePresence>
  );
}
