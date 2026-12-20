import { useEffect } from "react";
import { showBellHint } from "@/components/tips/laterHints";
import { notifyOverlayJustClosed } from "@/lib/notifyOverlayHost";
import { setNotificationPopoverOpen, useNotificationCenterStore } from "@/notifications/notificationCenterStore";
import { useUnreadCount } from "@/notifications/selectors";
import { titlebarIconButtonClass } from "../titlebarButtonClasses";
import { BellGlyph } from "./BellGlyph";
import { registerBellAnchor } from "./bellAnchor";

export function NotificationBellButton() {
  const open = useNotificationCenterStore((s) => s.popoverOpen);
  const unread = useUnreadCount();
  const tooltip = unread > 0 ? `${unread} unread` : "Notifications";

  useEffect(() => {
    if (unread > 0 && !open) showBellHint();
  }, [unread, open]);

  return (
    <div ref={registerBellAnchor} data-tip-anchor="bell" className="relative flex h-10 w-10 flex-shrink-0 items-center justify-center">
      <button
        type="button"
        data-tooltip={tooltip}
        aria-label={tooltip}
        aria-expanded={open}
        onClick={() => {
          if (!open && notifyOverlayJustClosed()) return;
          setNotificationPopoverOpen(!open);
        }}
        className={`group ${titlebarIconButtonClass}`}
      >
        <BellGlyph unread={unread} open={open} />
      </button>
    </div>
  );
}
