import { useState, useLayoutEffect, type CSSProperties } from "react";
import { useReducedMotion } from "framer-motion";
import { clampPct, ORB_CANCEL_POP_MS, ORB_COMPLETE_FILL_MS } from "./orbShared";

const CANCEL_POP_EASE = "cubic-bezier(0.4, 0, 1, 1)";

export function useOrbCompleteSequence(active: boolean, startPct: number) {
  const [ringPct, setRingPct] = useState(() => clampPct(startPct));
  const [completeVisual, setCompleteVisual] = useState(false);
  const [iconOpacity, setIconOpacity] = useState(0);
  const [iconScale, setIconScale] = useState(0.55);

  useLayoutEffect(() => {
    if (!active) {
      setCompleteVisual(false);
      setIconOpacity(0);
      setIconScale(0.55);
      return;
    }

    const start = clampPct(startPct);
    setRingPct(start);
    setCompleteVisual(false);
    setIconOpacity(0);
    setIconScale(0.55);

    let kick2 = 0;
    const kick1 = requestAnimationFrame(() => {
      kick2 = requestAnimationFrame(() => {
        setCompleteVisual(true);
        setRingPct(100);
        setIconOpacity(1);
        setIconScale(1);
      });
    });

    return () => {
      cancelAnimationFrame(kick1);
      cancelAnimationFrame(kick2);
    };
  }, [active, startPct]);

  return { ringPct, completeVisual, iconOpacity, iconScale };
}

export function useOrbCancelSequence(active: boolean, startPct: number) {
  const reducedMotion = useReducedMotion();
  const [ringPct, setRingPct] = useState(() => clampPct(startPct));
  const [popScale, setPopScale] = useState(1);
  const [popOpacity, setPopOpacity] = useState(1);
  const [popping, setPopping] = useState(false);
  const [popped, setPopped] = useState(false);

  useLayoutEffect(() => {
    if (!active) {
      setRingPct(clampPct(startPct));
      setPopScale(1);
      setPopOpacity(1);
      setPopping(false);
      setPopped(false);
      return;
    }

    const start = clampPct(startPct);
    setRingPct(start);
    setPopScale(1);
    setPopOpacity(1);
    setPopping(false);
    setPopped(false);

    let fillKick2 = 0;
    const fillKick1 = requestAnimationFrame(() => {
      fillKick2 = requestAnimationFrame(() => {
        setRingPct(100);
      });
    });

    let popKick = 0;
    const popStartTimer = window.setTimeout(() => {
      setPopping(true);
      popKick = requestAnimationFrame(() => {
        if (reducedMotion) {
          setPopOpacity(0);
          return;
        }
        setPopScale(0);
        setPopOpacity(0);
      });
    }, ORB_COMPLETE_FILL_MS);

    const popDoneTimer = window.setTimeout(() => {
      if (!reducedMotion) {
        setPopped(true);
      }
    }, ORB_COMPLETE_FILL_MS + ORB_CANCEL_POP_MS);

    return () => {
      cancelAnimationFrame(fillKick1);
      cancelAnimationFrame(fillKick2);
      cancelAnimationFrame(popKick);
      window.clearTimeout(popStartTimer);
      window.clearTimeout(popDoneTimer);
    };
  }, [active, startPct, reducedMotion]);

  return { ringPct, popScale, popOpacity, popping, popped };
}

export function cancelPopStyle(
  popping: boolean,
  popScale: number,
  popOpacity: number,
  reducedMotion: boolean | null,
): CSSProperties {
  return {
    transform: `scale(${popScale})`,
    opacity: popOpacity,
    transformOrigin: "center center",
    transition: popping
      ? reducedMotion
        ? `opacity ${ORB_CANCEL_POP_MS}ms ease-out`
        : `transform ${ORB_CANCEL_POP_MS}ms ${CANCEL_POP_EASE}, opacity ${ORB_CANCEL_POP_MS}ms ${CANCEL_POP_EASE}`
      : undefined,
  };
}
