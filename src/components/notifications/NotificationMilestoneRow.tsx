import { motion, useReducedMotion } from "motion/react";
import { Check, Trophy, Flame } from "@/components/icons/blade/icons";
import { formatAge } from "@/components/library/youtubeFeed";
import type { NotificationActionId, NotificationItem } from "@/notifications/types";
import { achievementTier } from "@/components/achievements/achievementCatalog";
import { AchievementBanner, AchievementStreakBanner } from "@/components/achievements/AchievementFace";
import { CARD_NOTES } from "@/components/achievements/page/cardNotes";
import { NotificationRecordRow } from "./NotificationRecordRow";
import { recordKind } from "./recordKind";

type Props = {
  item: NotificationItem;
  onAction: (item: NotificationItem, action: NotificationActionId) => void;
  onMarkRead: (item: NotificationItem) => void;
  onContextMenu: (item: NotificationItem, e: React.MouseEvent) => void;
  compact?: boolean;
};

const EASE_OUT = [0.16, 1, 0.3, 1] as const;
const DAY_MS = 86_400_000;
const WEEK = 7;

const ROW_ENTER = {
  hidden: { opacity: 0, y: -6 },
  show: { opacity: 1, y: 0, transition: { duration: 0.22, ease: EASE_OUT } },
};

/** "7-day streak" is a streak of 7; the generator words every streak this way. */
function streakDays(title: string): number | null {
  const m = /^(\d+)[\s-]*day streak/i.exec(title.trim());
  return m ? Number(m[1]) : null;
}

/** The seven days ending on the day it was reached, lit for each day inside the streak. */
function weekDays(reachedAt: number, streak: number): { letter: string; lit: boolean }[] {
  return Array.from({ length: WEEK }, (_, i) => {
    const day = new Date(reachedAt - (WEEK - 1 - i) * DAY_MS);
    return { letter: day.toLocaleDateString("en", { weekday: "narrow" }), lit: i >= WEEK - streak };
  });
}

/** The flame alone: the count lives in the headline so it is not said twice. The entrance is a spring pop. */
function StreakFlame({ read, reduceMotion }: { read: boolean; reduceMotion: boolean | null }) {
  return (
    <motion.div
      initial={reduceMotion ? false : { scale: 0.4, opacity: 0, y: 6 }}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 380, damping: 15, delay: 0.1 }}
      className="flex shrink-0 items-center"
    >
      <Flame size={44} aria-hidden className={read ? "text-stone-600" : "text-[color:var(--accent)]"} />
    </motion.div>
  );
}

const checkClass =
  "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-stone-500 opacity-0 transition-[opacity,color,background-color] duration-150 hover:bg-white/[0.07] hover:text-stone-100 focus-visible:bg-white/[0.07] focus-visible:text-stone-100 focus-visible:opacity-100 focus-visible:outline-none group-focus-within:opacity-100 group-hover:opacity-100";

/** A stats milestone. Achievement tiers wear their banner art; older streak rows keep the flame and week, anything else a trophy. */
export function NotificationMilestoneRow({ item, onAction, onMarkRead, onContextMenu, compact = false }: Props) {
  const reduceMotion = useReducedMotion();
  const streak = streakDays(item.title);
  const record = streak == null ? recordKind(item) : null;
  if (record) {
    return <NotificationRecordRow item={item} kind={record} onMarkRead={onMarkRead} onContextMenu={onContextMenu} compact={compact} />;
  }
  const read = item.read;
  const age = formatAge(item.createdAt / 1000);
  const tier = achievementTier(item.id);
  return (
    <motion.li
      layout="position"
      variants={ROW_ENTER}
      data-tooltip={tier ? undefined : (item.subtitle ?? undefined)}
      onContextMenu={(e) => onContextMenu(item, e)}
      className={`group relative flex items-center rounded-2xl transition-colors duration-150 focus-within:bg-white/[0.06] hover:bg-white/[0.06] ${
        tier ? "gap-1.5 p-1.5" : `gap-3 py-2 pl-3 pr-1.5 ${compact || !read ? "bg-white/[0.03]" : ""}`
      }`}
    >
      {tier ? (
        <button
          type="button"
          aria-label={`${tier.title}: open in Achievements`}
          onClick={() => onAction(item, "open-achievements")}
          className={`relative block min-w-0 flex-1 cursor-pointer rounded-xl text-left transition-opacity duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--accent)] ${read ? "opacity-60 group-hover:opacity-100" : ""}`}
        >
          {tier.family === "streak" ? (
            <AchievementStreakBanner tier={tier} width="fill" days={streak ?? tier.threshold} age={age} />
          ) : (
            <AchievementBanner tier={tier} width="fill" title={tier.title} sub={age} />
          )}
          {/* People meet achievements here first, so this is where they learn the card backs carry a note. */}
          {CARD_NOTES[tier.id] ? <span className="ach-note-tag">i left you a note</span> : null}
        </button>
      ) : streak != null ? (
        <>
          <StreakFlame read={read} reduceMotion={reduceMotion} />
          <div className="min-w-0 flex-1">
            <p className="flex items-baseline gap-1.5">
              <span className={`text-[14px] font-bold ${read ? "text-stone-500" : "text-stone-50"}`}>
                <span className={`font-display mr-1 text-[22px] font-extrabold leading-none tabular-nums ${read ? "" : "text-[color:var(--accent)]"}`}>
                  {streak}
                </span>
                day streak
              </span>
              <span className="text-[11px] font-medium text-stone-600">{age}</span>
            </p>
            <div className="mt-1.5 flex gap-1.5" aria-hidden>
              {weekDays(item.createdAt, streak).map((d, i, all) => (
                <motion.span
                  key={i}
                  initial={reduceMotion ? false : { scale: 0.3, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 520, damping: 18, delay: 0.25 + i * 0.05 }}
                  className={`flex h-[18px] w-[18px] items-center justify-center rounded-full text-[9px] font-bold ${
                    d.lit
                      ? `${read ? "bg-stone-600" : i === all.length - 1 ? "bg-stone-50" : "bg-[color:var(--accent)]"} text-stone-900`
                      : "bg-white/[0.05] text-stone-600"
                  }`}
                >
                  {d.lit ? <Check size={11} /> : d.letter}
                </motion.span>
              ))}
            </div>
          </div>
        </>
      ) : (
        <>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--rf-popover-raised)]">
            <Trophy size={20} aria-hidden className={read ? "text-stone-600" : "text-[color:var(--accent)]"} />
          </span>
          <div className="min-w-0 flex-1">
            <p className={`truncate text-[13px] font-semibold ${read ? "text-stone-400" : "text-stone-50"}`}>{item.title}</p>
            <p className="truncate text-[11px] text-stone-500">{[item.subtitle, age].filter(Boolean).join(" · ")}</p>
          </div>
        </>
      )}
      {!read ? (
        <button type="button" aria-label="Mark read" data-tooltip="Mark read" onClick={() => onMarkRead(item)} className={checkClass}>
          <Check size={15} />
        </button>
      ) : null}
    </motion.li>
  );
}
