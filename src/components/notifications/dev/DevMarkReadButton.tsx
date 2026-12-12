import { Check } from "lucide-react";
import type { NotificationItem } from "@/notifications/types";
import { sideButtonClass } from "../NotificationRowActions";

type Props = {
  item: NotificationItem;
  onMarkRead: (item: NotificationItem) => void;
};

/** Slides in from zero width on the card's hover so the title only gives up room while you point at it. */
export function DevMarkReadButton({ item, onMarkRead }: Props) {
  if (item.read) return null;
  return (
    <div className="-my-1.5 flex max-w-0 shrink-0 self-center overflow-hidden opacity-0 transition-[max-width,opacity] duration-150 group-focus-within:max-w-7 group-focus-within:opacity-100 group-hover:max-w-7 group-hover:opacity-100">
      <button
        type="button"
        aria-label="Mark read"
        data-tooltip="Mark read"
        onClick={() => onMarkRead(item)}
        className={sideButtonClass}
      >
        <Check size={15} strokeWidth={2.5} />
      </button>
    </div>
  );
}
