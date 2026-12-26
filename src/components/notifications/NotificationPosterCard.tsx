import { motion } from "motion/react";
import { formatAge } from "@/components/library/youtubeFeed";
import { FallbackImg } from "@/components/ui/FallbackImg";
import type { NotificationActionId, NotificationItem } from "@/notifications/types";
import { DevMarkReadButton } from "./dev/DevMarkReadButton";
import { ROW_ENTER } from "./dev/devCardStyle";

type Props = {
  item: NotificationItem;
  onAction: (item: NotificationItem, action: NotificationActionId) => void;
  onMarkRead: (item: NotificationItem) => void;
  onContextMenu: (item: NotificationItem, e: React.MouseEvent) => void;
};

/** An app note that brings its own art (912 x 400). Once read it shrinks to an ordinary row, unless it is a keeper. */
export function NotificationPosterCard({ item, onAction, onMarkRead, onContextMenu }: Props) {
  return (
    <motion.li
      layout="position"
      variants={ROW_ENTER}
      onContextMenu={(e) => onContextMenu(item, e)}
      className="group relative overflow-hidden rounded-2xl bg-[color:var(--rf-popover-raised)] transition-colors duration-150 hover:bg-[color-mix(in_srgb,white_6%,var(--rf-popover-raised))]"
    >
      <FallbackImg src={item.thumbnail} className="aspect-[912/400] w-full object-cover" fallback={null} />
      <button
        type="button"
        aria-label={item.title}
        onClick={() => onAction(item, "open-note")}
        className="absolute inset-0 rounded-2xl outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-stone-50"
      />
      <div className="pointer-events-none flex items-center gap-2 py-2.5 pl-4 pr-2.5">
        <p className="min-w-0 flex-1 text-[14px] font-bold leading-snug text-stone-50">{item.title}</p>
        <span className="shrink-0 text-[12px] text-stone-400">{formatAge(item.createdAt / 1000)}</span>
        <span className="pointer-events-auto relative flex">
          <DevMarkReadButton item={item} onMarkRead={onMarkRead} />
        </span>
      </div>
    </motion.li>
  );
}
