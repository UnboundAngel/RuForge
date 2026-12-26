import { useState } from "react";
import { motion } from "motion/react";
import { formatAge } from "@/components/library/youtubeFeed";
import { HoverMarqueeText } from "@/components/music/HoverMarqueeText";
import { notificationBody, notificationHeadline, notificationKicker, type NotificationKicker } from "@/notifications/panelModel";
import type { NotificationActionId, NotificationItem } from "@/notifications/types";
import { NotificationDevCard } from "./NotificationDevCard";
import { NotificationLeading } from "./NotificationLeading";
import { NotificationMilestoneRow } from "./NotificationMilestoneRow";
import { NotificationPosterCard } from "./NotificationPosterCard";
import { NotificationPrimaryAction, NotificationSideActions } from "./NotificationRowActions";
import { NotificationThumb } from "./NotificationThumb";

type Props = {
  item: NotificationItem;
  channelName: string | null;
  onAction: (item: NotificationItem, action: NotificationActionId) => void;
  onMarkRead: (item: NotificationItem) => void;
  onContextMenu: (item: NotificationItem, e: React.MouseEvent) => void;
  compact?: boolean;
  /** Inside a creator card, which already supplies the surface. */
  flat?: boolean;
};

/** Picks up the stagger of a creator card's list; outside one there is no parent variant and it stays inert. */
const ROW_ENTER = {
  hidden: { opacity: 0, y: -6 },
  show: { opacity: 1, y: 0, transition: { duration: 0.22, ease: [0.16, 1, 0.3, 1] as const } },
};

const TONE: Record<NotificationKicker["tone"], string> = {
  accent: "text-[color:var(--accent)]",
  danger: "text-rose-300",
  warn: "text-amber-300",
  muted: "text-stone-300",
};

const hasPoster = (item: NotificationItem) => item.kind === "app-note" && Boolean(item.thumbnail);
const showsPoster = (item: NotificationItem, compact: boolean) => hasPoster(item) && (Boolean(item.keepUnread) || (!item.read && !compact));

/** Uploads already name the channel and finished downloads say so in the kicker; only exceptions earn a corner badge. */
function quietBadge(item: NotificationItem, compact: boolean): boolean {
  if (!compact) return hasPoster(item);
  return hasPoster(item) || item.source === "watchlist" || (item.kind === "download-finished" && !item.ref.failedAttempts);
}

export function NotificationRow({ item, channelName, onAction, onMarkRead, onContextMenu, compact = false, flat = false }: Props) {
  const [hovered, setHovered] = useState(false);
  if (item.kind === "stats-milestone") {
    return <NotificationMilestoneRow item={item} onAction={onAction} onMarkRead={onMarkRead} onContextMenu={onContextMenu} compact={compact} />;
  }
  if (item.source === "dev") {
    return <NotificationDevCard item={item} onAction={onAction} onMarkRead={onMarkRead} onContextMenu={onContextMenu} compact={compact} />;
  }
  if (showsPoster(item, compact)) {
    return <NotificationPosterCard item={item} onAction={onAction} onMarkRead={onMarkRead} onContextMenu={onContextMenu} />;
  }
  const channel = notificationHeadline(item, channelName).channel ?? channelName;
  const kicker = notificationKicker(item, channelName);
  const { title, detail } = notificationBody(item, kicker);
  const age = formatAge(item.createdAt / 1000);
  const read = item.read;
  const titleTone = read ? "text-[12px] text-stone-400" : "text-[13px] text-stone-50";
  return (
    <motion.li
      layout="position"
      variants={ROW_ENTER}
      onContextMenu={(e) => onContextMenu(item, e)}
      onClick={(e) => {
        if (item.kind === "app-note" && !(e.target as Element).closest("button")) onAction(item, "open-note");
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`group relative flex items-center rounded-2xl transition-colors duration-150 focus-within:bg-white/[0.06] hover:bg-white/[0.06] ${item.kind === "app-note" ? "cursor-pointer " : ""}${
        compact
          ? `gap-2.5 py-1.5 pl-1.5 pr-1.5 ${flat ? "" : "bg-white/[0.03]"}`
          : read
            ? "gap-3 py-1.5 pl-2 pr-1.5"
            : "gap-3.5 bg-white/[0.035] py-2 pl-2 pr-1.5"
      }`}
    >
      <NotificationThumb
        item={item}
        compact={read}
        dense={compact}
        badge={quietBadge(item, compact) ? null : <NotificationLeading item={item} channelName={channel} />}
      >
        <NotificationPrimaryAction item={item} onAction={onAction} />
      </NotificationThumb>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-1.5 text-[11px] font-semibold">
          <HoverMarqueeText text={kicker.text} active={hovered} className={read ? "text-stone-500" : TONE[kicker.tone]} />
          <span className="shrink-0 font-medium text-stone-600">{age}</span>
        </div>
        {compact ? (
          <HoverMarqueeText text={title} active={hovered} className={`mt-0.5 font-semibold leading-snug ${titleTone}`} />
        ) : (
          <p className={`mt-0.5 line-clamp-2 font-semibold leading-snug ${titleTone}`}>{title}</p>
        )}
        {detail && !read ? <HoverMarqueeText text={detail} active={hovered} className="mt-0.5 text-[11px] text-stone-500" /> : null}
      </div>
      <NotificationSideActions item={item} onAction={onAction} onMarkRead={onMarkRead} dense={compact} />
    </motion.li>
  );
}
