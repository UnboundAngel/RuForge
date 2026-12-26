import { Check, Download } from "@/components/icons/blade/icons";
import type { NotificationActionId, NotificationItem } from "@/notifications/types";
import { ACTION_META, sideButtonClass } from "./notificationActionMeta";

type Props = {
  item: NotificationItem;
  onAction: (item: NotificationItem, action: NotificationActionId) => void;
  onMarkRead: (item: NotificationItem) => void;
  /** Island density: the buttons fade in on hover and take the title's room, so they never cover text. */
  dense?: boolean;
};

/** Upcoming premieres keep a visible but disabled Queue so the row explains why it cannot download yet. */
function queueHeld(item: NotificationItem): boolean {
  return item.source === "watchlist" && !item.actions.includes("queue");
}

/** The one action that lives on the art: the thing you most likely came to do. */
export function NotificationPrimaryAction({ item, onAction }: Omit<Props, "onMarkRead">) {
  const held = queueHeld(item);
  const action = held ? null : item.actions[0];
  if (!held && !action) return null;
  const label = held ? "Available after the premiere" : ACTION_META[action!].tooltip;
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={held || undefined}
      data-tooltip={label}
      onClick={held ? undefined : () => onAction(item, action!)}
      className={`absolute inset-0 flex items-center justify-center rounded-[10px] bg-black/45 opacity-0 transition-opacity duration-150 focus-visible:opacity-100 focus-visible:outline-none group-hover:opacity-100 ${
        held ? "cursor-default text-stone-400" : "text-stone-50"
      }`}
    >
      {held ? <Download size={22} /> : ACTION_META[action!].icon(22)}
    </button>
  );
}

/** Everything else, in a slim column that fades in with the row's hover. */
export function NotificationSideActions({ item, onAction, onMarkRead, dense = false }: Props) {
  const rest = queueHeld(item) ? item.actions : item.actions.slice(1);
  if (dense && rest.length === 0 && item.read) return null;
  return (
    <div
      className={`opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 ${
        dense
          ? "flex max-w-0 shrink-0 items-center gap-0.5 overflow-hidden transition-[opacity,max-width] duration-[150ms,0ms] delay-[0ms,150ms] group-focus-within:max-w-24 group-focus-within:delay-0 group-hover:max-w-24 group-hover:delay-0"
          : "flex w-7 shrink-0 flex-col items-center gap-1 transition-opacity duration-150"
      }`}
    >
      {rest.map((action) => (
        <button
          key={action}
          type="button"
          aria-label={ACTION_META[action].tooltip}
          data-tooltip={ACTION_META[action].tooltip}
          onClick={() => onAction(item, action)}
          className={sideButtonClass}
        >
          {ACTION_META[action].icon(15)}
        </button>
      ))}
      {!item.read ? (
        <button
          type="button"
          aria-label="Mark read"
          data-tooltip="Mark read"
          onClick={() => onMarkRead(item)}
          className={sideButtonClass}
        >
          <Check size={15} />
        </button>
      ) : null}
    </div>
  );
}
