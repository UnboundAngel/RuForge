import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence } from "motion/react";

import { inkMargin } from "@/components/tips/inkPaths";
import { TipTrail } from "@/components/tips/TipInk";
import { useTipAnchor } from "@/components/tips/useTipAnchor";

/**
 * The pen line from the number of the step you're on to the real control that does it, ringed where it sits on
 * screen, like the welcome's ink. Drawn over the whole Music shell (not inside the card, whose entrance transform
 * would pin a fixed layer to itself), and only once the card has landed.
 */
export function ChapterTrail({ from, to, card, delayMs, reduce }: {
  from: string | null;
  to: string;
  /** Anchor of the card, whose left edge the trail climbs past. */
  card: string;
  delayMs: number;
  reduce: boolean;
}) {
  const [landed, setLanded] = useState(reduce);
  useEffect(() => {
    if (reduce) return;
    const t = window.setTimeout(() => setLanded(true), delayMs);
    return () => window.clearTimeout(t);
  }, [delayMs, reduce]);

  const on = landed && !!from;
  const source = useTipAnchor(on && from ? from : undefined);
  const target = useTipAnchor(on ? to : undefined);
  const frame = useTipAnchor(on ? card : undefined);
  const ink = useMemo(
    () => (source && target && frame ? inkMargin(source, target, frame) : null),
    [source, target, frame],
  );
  const host = document.querySelector<HTMLElement>('[data-music-mode="true"]');
  if (!host) return null;

  return createPortal(
    <AnimatePresence>
      {ink && from ? <TipTrail key={from} ink={ink} runKey={from} reduce={reduce} className="rf-chapter-trail" /> : null}
    </AnimatePresence>,
    host,
  );
}
