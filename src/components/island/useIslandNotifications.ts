import { openCreatorFromNotifications } from "@/notifications/openCreator";
import { useEffect, useMemo, useSyncExternalStore } from "react";

import {
  getOnboardingIslandOccupied,
  subscribeOnboardingIslandOccupiedChange,
} from "@/lib/onboardingRadialBridge";

import { mainChannelHandlers, mainPrefsHandlers } from "@/components/notifications/mainPanelHandlers";
import type { NotificationCenterPanelProps } from "@/components/notifications/NotificationCenterPanel";
import { useNotificationPrefs } from "@/components/notifications/useNotificationPrefs";
import { setNotificationTab, useNotificationCenterStore } from "@/notifications/notificationCenterStore";
import {
  closeNotificationPopover,
  markEveryNotificationRead,
  markOneNotificationRead,
  runNotificationAction,
} from "@/notifications/popoverActions";
import { useNotificationItems } from "@/notifications/selectors";
import { useChannelsUiStore } from "@/watchlist/channelManage";
import type { WatchedChannel } from "@/watchlist/types";
import { openNotificationSettings } from "@/watchlist/watchlistSettings";
import { useWatchlistStore } from "@/watchlist/watchlistStore";
import { useRuforgeStore } from "@/store/ruforgeStore";

const NO_CHANNELS: WatchedChannel[] = [];

/** Settings > Appearance > Notifications in island; on unless turned off. */
function useIslandNotificationsSetting(): boolean {
  return useRuforgeStore((s) => s.settings.islandNotifications !== false);
}

// Whether a mounted ActivityIsland can show the panel (not shell-blocked, not dev capture).
let islandMounted = false;
const mountListeners = new Set<() => void>();
function setIslandMounted(next: boolean) {
  if (islandMounted === next) return;
  islandMounted = next;
  mountListeners.forEach((l) => l());
}
function subscribeIslandMounted(l: () => void) {
  mountListeners.add(l);
  return () => void mountListeners.delete(l);
}
const getIslandMounted = () => islandMounted;

/** True when the bell's panel really renders in the island; else the popover must host it. */
export function useIslandCanHostNotifications(): boolean {
  const enabled = useIslandNotificationsSetting();
  const mounted = useSyncExternalStore(subscribeIslandMounted, getIslandMounted, getIslandMounted);
  const onboardingOccupied = useSyncExternalStore(
    subscribeOnboardingIslandOccupiedChange,
    getOnboardingIslandOccupied,
    getOnboardingIslandOccupied,
  );
  return enabled && mounted && !onboardingOccupied;
}

/** Whether the bell uses the island, plus panel props while the center is open there (else null). */
export function useIslandNotifications(blocked: boolean): {
  enabled: boolean;
  panel: NotificationCenterPanelProps | null;
} {
  const enabled = useIslandNotificationsSetting();
  const showPanel = enabled && !blocked;
  useEffect(() => {
    setIslandMounted(!blocked);
    return () => setIslandMounted(false);
  }, [blocked]);
  const open = useNotificationCenterStore((s) => s.popoverOpen);
  const tab = useNotificationCenterStore((s) => s.tab);
  const items = useNotificationItems();
  const channels = useWatchlistStore((s) => s.snapshot?.channels ?? NO_CHANNELS);
  const channelsUi = useChannelsUiStore();
  const prefs = useNotificationPrefs();

  const panel = useMemo<NotificationCenterPanelProps | null>(
    () =>
      showPanel && open
        ? {
            items,
            channels,
            channelsUi,
            channelHandlers: mainChannelHandlers,
            prefs,
            prefsHandlers: mainPrefsHandlers,
            tab,
            onAction: (item, action) => void runNotificationAction(item, action),
            onMarkRead: markOneNotificationRead,
            onMarkAllRead: markEveryNotificationRead,
            onTab: setNotificationTab,
            onOpenSettings: openNotificationSettings,
            onOpenCreator: openCreatorFromNotifications,
            onClose: closeNotificationPopover,
          }
        : null,
    [showPanel, open, items, channels, channelsUi, prefs, tab],
  );
  return { enabled, panel };
}
