import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { useRuforgeStore } from "@/store/ruforgeStore";
import "../../styles/achievements-page.css";
import { BackButton } from "../ui/BackButton";
import type { AchievementFamily } from "./achievementCatalog";
import { AchievementsLoadError } from "./AchievementsLoadError";
import { backToProfile } from "./openAchievements";
import { AchievementsHero } from "./page/AchievementsHero";
import { FamilyPlate } from "./page/FamilyPlate";
import { RankLegend } from "./page/RankLegend";
import { useAchievements } from "./useAchievements";

/** The Achievements gallery: a hero, one plate per family with its tiers fanned out, and the rank colophon. */
export function AchievementsPage() {
  const { state, failed, retry } = useAchievements();
  const reduce = useReducedMotion();
  const detail = useRuforgeStore((s) => s.musicDetail);
  const focus = detail?.kind === "achievements" ? detail.family : undefined;
  const focusTier = detail?.kind === "achievements" ? detail.tier : undefined;
  const plates = useRef(new Map<string, HTMLElement>());

  const jump = (family: AchievementFamily) =>
    plates.current.get(family)?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });

  useEffect(() => {
    if (state && focus) plates.current.get(focus)?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
    // Only on arrival and once the plates exist; later state refreshes must not yank the scroll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail, state == null]);

  return (
    <div className="ach-page">
      <BackButton onClick={backToProfile} label="Profile" tone="inherit" className="ach-page-back" />
      <AchievementsHero state={state} onJump={jump} />
      <div className="ach-plates">
        {state?.families.map((f) => (
          <FamilyPlate
            key={f.def.family}
            fam={f}
            openTier={f.def.family === focus ? focusTier : undefined}
            ref={(el) => {
              if (el) plates.current.set(f.def.family, el);
              else plates.current.delete(f.def.family);
            }}
          />
        ))}
        {failed ? <AchievementsLoadError onRetry={retry} /> : null}
        {!state && !failed ? Array.from({ length: 2 }, (_, i) => <div key={i} className="ach-plate-skeleton animate-pulse" />) : null}
      </div>
      <RankLegend />
    </div>
  );
}
