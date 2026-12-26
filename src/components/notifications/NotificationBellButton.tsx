import { useEffect } from "react";
import { showBellHint } from "@/components/tips/laterHints";
import { closeTip } from "@/components/tips/tipStore";
import { noteHintSeen } from "@/lib/starterProgress";
import { notifyOverlayJustClosed } from "@/lib/notifyOverlayHost";
import { setNotificationPopoverOpen, useNotificationCenterStore } from "@/notifications/notificationCenterStore";
import { useUnreadCount } from "@/notifications/selectors";
import { useWatchlistStore } from "@/watchlist/watchlistStore";
import { titlebarIconButtonClass } from "../titlebarButtonClasses";
import { BellIcon } from "@/components/icons/blade/BladeNextIcons";
import { registerBellAnchor } from "./bellAnchor";

export function NotificationBellButton() {
  const open = useNotificationCenterStore((s) => s.popoverOpen);
  const unread = useUnreadCount();
  const localIn = useNotificationCenterStore((s) => s.loaded);
  const watchlistIn = useWatchlistStore((s) => s.snapshot !== null);
  const tooltip = unread > 0 ? `${unread} unread` : "Notifications";

  useEffect(() => {
    // Opening the bell answers the hint; it must not linger over what a row opens next.
    if (open) {
      noteHintSeen("bell");
      closeTip("hint-bell", false);
    } else if (unread > 0) showBellHint();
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
        <span className={`inline-flex ${unread > 0 || open ? "rf-bell-lit" : ""}`}>
          {/* Remounts as each source loads, so what was already unread does not strike the bell. */}
          <BellIcon key={`${localIn}-${watchlistIn}`} count={unread} open={open} />
        </span>
      </button>
    </div>
  );
}
