import type { NotificationActionId, NotificationCenterFilter, NotificationItem, NotificationKind } from "./types";

export const NOTIFICATION_FILTERS: readonly { id: NotificationCenterFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "watchlist", label: "Uploads" },
  { id: "download", label: "Downloads" },
  { id: "dev", label: "Dev" },
];

export function filterNotificationItems(
  items: NotificationItem[],
  filter: NotificationCenterFilter,
): NotificationItem[] {
  return filter === "all" ? items : items.filter((i) => i.source === filter);
}

/** These move the user to another surface, so the popover would only sit on top of it. */
const CLOSING_ACTIONS: ReadonlySet<NotificationActionId> = new Set([
  "open-explorer",
  "sign-in",
  "play",
  "open-storage-settings",
  "open-achievements",
  "open-note",
]);

export function actionClosesPopover(action: NotificationActionId): boolean {
  return CLOSING_ACTIONS.has(action);
}

/** The count hanging under the title bar bell; empty when nothing is unread. */
export function unreadBadgeLabel(count: number): string {
  return count > 99 ? "99+" : count > 0 ? String(count) : "";
}

/** Unread order: channel uploads, then dev announcements, then everything else. Read rows keep time order. */
function freshRank(item: NotificationItem): number {
  return item.source === "watchlist" ? 0 : item.source === "dev" ? 1 : 2;
}

export function splitByRead(items: NotificationItem[]): { fresh: NotificationItem[]; earlier: NotificationItem[] } {
  const fresh: NotificationItem[] = [];
  const earlier: NotificationItem[] = [];
  for (const item of items) (item.read ? earlier : fresh).push(item);
  // Array.sort is stable, so each tier keeps its newest-first order.
  fresh.sort((a, b) => freshRank(a) - freshRank(b));
  return { fresh, earlier };
}

const WATCHLIST_VERB: Partial<Record<NotificationKind, string>> = {
  upload: "uploaded",
  premiere: "scheduled a premiere",
  live: "is live",
};

export type NotificationHeadline = { channel: string | null; verb: string | null; title: string };

/** Premiere and live rows keep their status in `subtitle`, so their channel name comes from the followed list. */
export function notificationHeadline(item: NotificationItem, channelName: string | null): NotificationHeadline {
  const verb = WATCHLIST_VERB[item.kind] ?? null;
  const channel = item.source === "watchlist" ? channelName || (item.kind === "upload" ? item.subtitle : null) : null;
  if (!verb || !channel) return { channel: null, verb: null, title: item.title };
  return { channel, verb, title: item.title };
}

export type NotificationKicker = { text: string; tone: "accent" | "danger" | "warn" | "muted" };

const DOWNLOAD_KICKER: Partial<Record<NotificationKind, NotificationKicker>> = {
  "download-finished": { text: "Downloaded", tone: "accent" },
  "download-failed": { text: "Download failed", tone: "danger" },
  "download-timed-out": { text: "Timed out", tone: "danger" },
  "download-blocked": { text: "Held", tone: "warn" },
  "download-paused": { text: "Paused", tone: "warn" },
  "security-blocked": { text: "Security", tone: "muted" },
  "playlist-new": { text: "New in playlist", tone: "accent" },
  "app-note": { text: "New", tone: "accent" },
};

/** The short line above the title: what happened and who did it, so the title only names the video. */
export function notificationKicker(item: NotificationItem, channelName: string | null): NotificationKicker {
  const download = DOWNLOAD_KICKER[item.kind];
  if (download) return download;
  const { channel, verb } = notificationHeadline(item, channelName);
  if (channel && verb) return { text: `${channel} ${verb}`, tone: item.kind === "upload" ? "muted" : "accent" };
  if (item.kind === "live") return { text: "Live now", tone: "accent" };
  if (item.kind === "premiere") return { text: "Premiere", tone: "accent" };
  return { text: "New upload", tone: "muted" };
}

/** Letters and digits only: file names drop or swap the punctuation a title carries. */
function looseText(s: string): string {
  return s.toLowerCase().replace(/\.[a-z0-9]{2,4}$/, "").replace(/[^\p{L}\p{N}]+/gu, "");
}

/**
 * Subtitle under the title, unless it only repeats the title, the channel, or the kicker.
 * A finished download's subtitle is its file name; Show in folder already covers that.
 */
export function notificationDetail(item: NotificationItem): string | null {
  const detail = item.subtitle?.trim();
  if (!detail) return null;
  if (item.kind === "upload" || item.kind === "live" || item.kind === "download-finished") return null;
  const loose = looseText(detail);
  const title = looseText(item.title);
  if (loose === title || title.startsWith(loose) || loose.startsWith(title)) return null;
  return detail;
}

/** Title and detail lines. A job that never learned its name falls back to "Download failed", which the kicker already says. */
export function notificationBody(item: NotificationItem, kicker: NotificationKicker): { title: string; detail: string | null } {
  const detail = notificationDetail(item);
  const t = looseText(item.title);
  if (t !== looseText(kicker.text) && !FALLBACK_TITLES.has(t)) return { title: item.title, detail };
  return { title: detail ?? "Untitled video", detail: null };
}

/** `downloadItems` titles for jobs that never got a name. */
const FALLBACK_TITLES = new Set(["downloadfinished", "downloadfailed", "downloadtimedout"]);
