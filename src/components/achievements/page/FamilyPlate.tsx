import { forwardRef, useEffect, useRef, useState, type CSSProperties } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";
import { motionDuration, overlaySettleTransition } from "@/lib/overlayMotion";
import { RANK_NAME } from "../achievementCatalog";
import { reachedLabel } from "../AchievementFace";
import type { FamilyProgress } from "../useAchievements";
import { RANK_TINT } from "./rankTint";
import { TierDeck } from "./TierDeck";

type Props = {
  fam: FamilyProgress;
  /** Tier id a notification opened the page on: raised and turned over to its back. */
  openTier?: string;
};

/** One family: a one-line caption for the picked tier over the family's tiers laid out as a row of cards. */
export const FamilyPlate = forwardRef<HTMLElement, Props>(function FamilyPlate({ fam, openTier }, outer) {
  const reduce = useReducedMotion();
  const host = useRef<HTMLElement | null>(null);
  const inView = useInView(host, { once: true, margin: "0px 0px -15% 0px" });
  const { def, reachedAt, next } = fam;
  const opened = openTier ? def.tiers.findIndex((t) => t.id === openTier) : -1;
  const [picked, setPicked] = useState(opened >= 0 ? opened : (next?.index ?? fam.best?.index ?? 0));
  const [flipped, setFlipped] = useState(opened >= 0);
  // The page may already be open when another notification is clicked.
  useEffect(() => {
    if (opened < 0) return;
    setPicked(opened);
    setFlipped(true);
  }, [opened]);
  // Clicking the raised card turns it over; clicking another raises that one and turns it over in the same move.
  const pick = (i: number) => {
    if (i === picked) setFlipped((f) => !f);
    else {
      setPicked(i);
      setFlipped(true);
    }
  };
  const tier = def.tiers[picked];
  const at = reachedAt[picked];
  const status = at != null ? reachedLabel(at) : tier === next ? (fam.toGo ?? "Locked") : "Locked";

  const attach = (el: HTMLElement | null) => {
    host.current = el;
    if (typeof outer === "function") outer(el);
    else if (outer) outer.current = el;
  };

  return (
    <section ref={attach} className="ach-plate" data-tiers={def.tiers.length} style={{ "--n": def.tiers.length } as CSSProperties}>
      <motion.div
        key={tier.id}
        className="ach-caption"
        style={{ "--tint": RANK_TINT[tier.rank] } as CSSProperties}
        data-locked={at == null || undefined}
        initial={{ opacity: 0, y: 6 }}
        animate={inView ? { opacity: 1, y: 0 } : undefined}
        transition={motionDuration(reduce, overlaySettleTransition)}
      >
        <h2>{tier.title}</h2>
        <span className="ach-caption-rank">{RANK_NAME[tier.rank]}</span>
        <span className="ach-caption-status">{status}</span>
      </motion.div>

      <TierDeck fam={fam} picked={picked} flipped={flipped} onPick={pick} inView={inView} />
    </section>
  );
});
