import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useAutoClear } from "@/hooks/useAutoClear";
import { exitTransition, motionDuration, overlayPanelTransition, overlaySettleTransition } from "@/lib/overlayMotion";
import { useNotificationCenterStore } from "@/notifications/notificationCenterStore";
import "../../styles/starter-unlock-toast.css";
import { achievementTier, type AchievementTier } from "./achievementCatalog";
import { AchievementEmblem } from "./AchievementFace";
import { openAchievementCard } from "./openAchievements";

const SEEN_KEY = "ruforge-starter-unlock-toast-seen";
const SHOW_MS = 7000;
/** A starter row recorded long ago is a restored record, not something that just happened. */
const FRESH_MS = 10 * 60_000;
const STARTER_PREFIX = "stats:starter:";

function alreadyShown(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return true;
  }
}

function markShown(): void {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    /* worst case it shows once more next launch */
  }
}

/**
 * The achievements intro: the first starter badge anyone earns gets one small card with the badge popping in.
 * It rides the bell's milestone rows, so upgraders (whose starters are collected silently) never see it.
 * Mount once in the main window, outside any page.
 */
export function StarterUnlockToast() {
  const reduce = useReducedMotion();
  const [tier, setTier] = useState<AchievementTier | null>(null);
  const hide = useCallback(() => setTier(null), []);
  useAutoClear(tier, setTier, null, SHOW_MS);

  useEffect(() => {
    if (alreadyShown()) return;
    const unsubscribe = useNotificationCenterStore.subscribe((s, prev) => {
      if (s.local === prev.local) return;
      const row = s.local.find(
        (i) => i.id.startsWith(STARTER_PREFIX) && !i.read && Date.now() - i.createdAt < FRESH_MS,
      );
      const found = row ? achievementTier(row.id) : null;
      if (!found) return;
      markShown();
      unsubscribe();
      setTier(found);
    });
    return unsubscribe;
  }, []);

  const open = () => {
    if (!tier) return;
    openAchievementCard(tier.family, tier.id);
    hide();
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-32 z-[350] flex justify-center px-4" aria-live="polite">
      <AnimatePresence>
        {tier ? (
          <motion.div
            key={tier.id}
            role="status"
            className="rf-toast rf-starter-toast pointer-events-auto"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, transition: exitTransition(reduce, overlayPanelTransition) }}
            transition={motionDuration(reduce, overlayPanelTransition)}
          >
            <motion.div
              className="rf-starter-toast-badge"
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
              animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1 }}
              transition={reduce ? { duration: 0 } : { ...overlaySettleTransition, delay: 0.12 }}
            >
              <AchievementEmblem tier={tier} size={44} locked={false} />
            </motion.div>
            <div className="rf-starter-toast-text">
              <b>{tier.title}</b>
              <span>Your first badge. More wait in Achievements</span>
            </div>
            <button type="button" className="rf-toast-action rf-starter-toast-action" onClick={open}>
              See it
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
