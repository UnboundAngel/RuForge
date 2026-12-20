import { motion, useReducedMotion } from "framer-motion";
import { overlaySettleTransition } from "@/lib/overlayMotion";
import { RANK_NAME } from "../achievementCatalog";
import { AchievementCard } from "../AchievementFace";
import { reachedLabel } from "../reachedLabel";
import type { FamilyProgress } from "../useAchievements";
import { FlipCard } from "./CardBack";
import { Tilt, TiltChrome } from "./Tilt";

type Props = { fam: FamilyProgress; picked: number; flipped: boolean; onPick: (i: number) => void; inView: boolean };

/** A family's tiers in one even row, lowest on the left; the picked card stands raised and can show its back. */
export function TierDeck({ fam, picked, flipped, onPick, inView }: Props) {
  const reduce = useReducedMotion();
  const { def, reachedAt, next } = fam;

  return (
    <div className="ach-deck">
      <ol className="ach-deck-stage">
        {def.tiers.map((t, i) => {
          const at = reachedAt[i];
          const chasing = t === next;
          const sub = at != null ? reachedLabel(at) : chasing && fam.toGo ? fam.toGo : "Locked";
          return (
            <motion.li
              key={t.id}
              className="ach-deck-slot"
              initial={{ opacity: 0, y: 36 }}
              animate={inView ? { opacity: 1, y: 0 } : undefined}
              transition={reduce ? { duration: 0 } : { ...overlaySettleTransition, delay: 0.06 + i * 0.05 }}
            >
              <button
                type="button"
                className="ach-deck-card"
                data-picked={i === picked || undefined}
                data-chasing={(chasing && at == null) || undefined}
                onClick={() => onPick(i)}
                aria-pressed={i === picked}
                aria-label={`${t.title}, ${RANK_NAME[t.rank]}, ${at != null ? "collected" : "locked"}`}
              >
                <Tilt>
                  <FlipCard tier={t} collected={at != null} flipped={flipped && i === picked}>
                    <AchievementCard tier={t} width="fill" reachedAt={at} sub={sub} ghost overlay={<TiltChrome />} />
                  </FlipCard>
                </Tilt>
              </button>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}
