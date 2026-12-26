import { achievementTier } from "@/components/achievements/achievementCatalog";
import { openAchievementCard } from "@/components/achievements/openAchievements";
import { markAllLocalRead, markLocalRead, useNotificationCenterStore } from "../notificationCenterStore";
import { OPEN_NOTE_EVENT, type NotificationItem, type NotificationSource } from "../types";

let memo: { local: NotificationItem[]; items: NotificationItem[] } | null = null;

// Tier rows recorded before they could be opened were saved with no actions; the overlay only runs listed ones.
function withOpen(item: NotificationItem): NotificationItem {
  if (item.actions.includes("open-achievements") || !achievementTier(item.id)) return item;
  return { ...item, actions: [...item.actions, "open-achievements"] };
}

function items(): NotificationItem[] {
  const { local } = useNotificationCenterStore.getState();
  if (memo && memo.local === local) return memo.items;
  const next = local
    .filter((i) => i.source === "stats")
    .map(withOpen)
    .sort((a, b) => b.createdAt - a.createdAt);
  memo = { local, items: next };
  return next;
}

/** Milestone and app notes. Achievement tiers open their card on the Achievements page; other milestones have no actions. */
export const statsSource: NotificationSource = {
  id: "stats",
  items,
  markRead: (ids) => markLocalRead(ids),
  markAllRead: () => markAllLocalRead(),
  runAction: (item, action) => {
    if (action === "open-note") window.dispatchEvent(new CustomEvent(OPEN_NOTE_EVENT, { detail: item.id }));
    const tier = action === "open-achievements" ? achievementTier(item.id) : null;
    if (tier) openAchievementCard(tier.family, tier.id);
    return undefined;
  },
  subscribe: (onChange) =>
    useNotificationCenterStore.subscribe((st, prev) => {
      if (st.local !== prev.local) onChange();
    }),
};
