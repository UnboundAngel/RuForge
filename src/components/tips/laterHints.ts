import { currentSessionIndex, hintAllowed, noteHintSeen } from "@/lib/starterProgress";
import { setNotificationPopoverOpen } from "@/notifications/notificationCenterStore";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { showTip, useTips, type Tip } from "./tipStore";

/** Hints for features the user is about to meet, one per moment of need, each once ever. */

type LaterHintId = "bell" | "drag-out" | "shortcuts" | "games-rank";

const SHORTCUTS_MIN_SESSION = 4;
const SHORTCUTS_FIRST_CHECK_MS = 45_000;
const SHORTCUTS_RECHECK_MS = 20_000;

function showOnce(id: LaterHintId, tip: Omit<Tip, "id">): boolean {
  if (!hintAllowed(id) || useTips.getState().queue.length > 0) return false;
  noteHintSeen(id);
  showTip({ id: `hint-${id}`, ...tip });
  return true;
}

export function showBellHint(): boolean {
  return showOnce("bell", {
    message:
      "You've got something new in the bell. Downloads, new uploads from channels you follow, achievements (and the odd note from the dev) all land here.",
    emphasis: "the bell",
    anchor: "bell",
    action: { label: "Open it", run: () => setNotificationPopoverOpen(true) },
    dismissLabel: "Got it",
  });
}

/** `anchor` is the hovered card's cover, so the trail circles the very thing to drag. */
export function showDragOutHint(anchor?: string): boolean {
  return showOnce("drag-out", {
    message: "You can drag a finished download straight out of RuForge into Discord, an editor, any folder.",
    emphasis: "drag a finished download",
    anchor,
    action: { label: "Nice", run: () => {} },
    dismissLabel: "Got it",
  });
}

export function showGamesRankHint(): boolean {
  return showOnce("games-rank", {
    message: "Every game gets a rank, and it climbs with the clips you save for it.",
    emphasis: "a rank",
    action: { label: "Got it", run: () => {} },
  });
}

function openShortcutsPage(): void {
  const st = useRuforgeStore.getState();
  st.setSettingsTab("shortcuts");
  st.openSettings();
}

function calmMoment(): boolean {
  const st = useRuforgeStore.getState();
  return !st.settingsOpen && !st.downloaderOpen && useTips.getState().queue.length === 0;
}

export function showShortcutsHint(): boolean {
  if (currentSessionIndex() < SHORTCUTS_MIN_SESSION || !calmMoment()) return false;
  return showOnce("shortcuts", {
    message: "Most things in RuForge have a shortcut. Ctrl+/ opens the whole list anytime.",
    emphasis: "Ctrl+/",
    action: { label: "Show me", run: openShortcutsPage },
    dismissLabel: "Later",
  });
}

/** Mount once from App. Tries again until the app is calm; stops for good after the hint shows or was seen. */
export function scheduleShortcutsHint(): () => void {
  if (currentSessionIndex() < SHORTCUTS_MIN_SESSION) return () => {};
  let timer: ReturnType<typeof setTimeout> | null = null;
  const attempt = () => {
    if (!hintAllowed("shortcuts")) return;
    if (showShortcutsHint()) return;
    timer = setTimeout(attempt, SHORTCUTS_RECHECK_MS);
  };
  timer = setTimeout(attempt, SHORTCUTS_FIRST_CHECK_MS);
  return () => {
    if (timer) clearTimeout(timer);
  };
}
