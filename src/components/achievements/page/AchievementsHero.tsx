import { useLayoutEffect, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { overlaySettleTransition } from "@/lib/overlayMotion";
import type { AchievementFamily, AchievementTier } from "../achievementCatalog";
import { AchievementCard, AchievementEmblem } from "../AchievementFace";
import { showcaseOrder, type AchievementsState, type FamilyProgress } from "../useAchievements";
import { paintHeroRibbons } from "./heroRibbons";
import { Tilt, TiltChrome } from "./Tilt";

/** Each family's showpiece: its best tier, or the one it is chasing. */
function showpiece(f: FamilyProgress) {
  const tier = f.best ?? f.next ?? f.def.tiers[0];
  return { tier, at: f.best ? f.bestAt : null, sub: f.best ? undefined : (f.toGo ?? undefined) };
}

// Behind, front, behind: the strongest family takes the middle like a held hand of cards.
const HAND_SLOTS = ["left", "center", "right"] as const;

function Ribbons() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = canvas.current;
    if (!c) return;
    let last = "";
    const paint = () => {
      const key = `${c.clientWidth}x${c.clientHeight}`;
      if (key === last) return;
      last = key;
      paintHeroRibbons(c, c.clientWidth, c.clientHeight);
    };
    paint();
    const ro = new ResizeObserver(paint);
    ro.observe(c);
    return () => ro.disconnect();
  }, []);
  return <canvas ref={canvas} className="ach-hero-ribbons" aria-hidden />;
}

type HandCard = { key: string; fam: FamilyProgress; tier: AchievementTier; at: number | null; sub?: string; chasing: boolean };

/** Three cards for the hero. With nothing collected yet, three showpieces would all be the same first rank,
 *  so the hand shows the closest family's first three tiers instead: a preview of the ladder ahead. */
function dealHand(state: AchievementsState | null): HandCard[] {
  if (!state) return [];
  const ranked = showcaseOrder(state.families);
  if (state.collected === 0 && ranked[0] && ranked[0].def.tiers.length >= 3) {
    const fam = ranked[0];
    return [1, 0, 2].map((i) => {
      const tier = fam.def.tiers[i];
      const chasing = fam.next?.index === i;
      return { key: tier.id, fam, tier, at: null, sub: chasing ? (fam.toGo ?? undefined) : "Locked", chasing };
    });
  }
  if (ranked.length < 3) return [];
  return [ranked[1], ranked[0], ranked[2]].map((fam) => {
    const { tier, at, sub } = showpiece(fam);
    return { key: fam.def.family, fam, tier, at, sub, chasing: at == null };
  });
}

export function AchievementsHero({ state, onJump }: { state: AchievementsState | null; onJump: (f: AchievementFamily) => void }) {
  const reduce = useReducedMotion();
  const hand = dealHand(state);
  const settle = (delay: number) => (reduce ? { duration: 0 } : { ...overlaySettleTransition, delay });

  return (
    <header className="ach-hero">
      <Ribbons />
      <div className="ach-hero-copy">
        <motion.h1 className="ach-hero-title" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={settle(0)}>
          Achievements
        </motion.h1>
        <motion.p className="ach-hero-count" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={settle(0.08)}>
          <b>{state?.collected ?? 0}</b>
          <span>of {state?.total ?? 33} collected</span>
        </motion.p>
        {state ? (
          <div className="ach-hero-emblems">
            {state.families.map((f, i) => {
              const { tier, at } = showpiece(f);
              return (
                <motion.button
                  key={f.def.family}
                  type="button"
                  onClick={() => onJump(f.def.family)}
                  aria-label={`Jump to ${f.def.name}`}
                  className="ach-hero-emblem"
                  initial={{ opacity: 0, scale: 0.86 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={settle(0.16 + i * 0.04)}
                >
                  <AchievementEmblem tier={tier} size={46} locked={at == null} ghost />
                  <span>{f.def.name}</span>
                </motion.button>
              );
            })}
          </div>
        ) : null}
      </div>

      <div className="ach-hand" aria-hidden={!state}>
        {hand.map(({ key, fam, tier, at, sub, chasing }, i) => {
          return (
            <motion.button
              key={key}
              type="button"
              data-slot={HAND_SLOTS[i]}
              data-chasing={chasing || undefined}
              className="ach-hand-card"
              onClick={() => onJump(fam.def.family)}
              aria-label={`${fam.def.name}: ${tier.title}`}
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={settle(0.12 + (i === 1 ? 0 : 0.08))}
            >
              <Tilt>
                <AchievementCard tier={tier} width="fill" reachedAt={at} sub={sub} ghost overlay={<TiltChrome />} />
              </Tilt>
            </motion.button>
          );
        })}
      </div>
    </header>
  );
}
