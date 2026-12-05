import { useRef, type RefObject } from "react";
import { useTitlebarClickOut } from "./useTitlebarClickOut";

export function IslandClickOutBackdrop({
  notificationsOpen,
  isExpanded,
  islandRef,
  onCloseNotifications,
  onCollapse,
}: {
  notificationsOpen: boolean;
  isExpanded: boolean;
  islandRef: RefObject<HTMLElement | null>;
  onCloseNotifications: () => void;
  onCollapse: () => void;
}) {
  const backdropRef = useRef<HTMLButtonElement>(null);
  // Notifications skip this: the bell's own click would reopen the popover the press just closed.
  useTitlebarClickOut(isExpanded && !notificationsOpen, backdropRef, islandRef, onCollapse);

  if (!notificationsOpen && !isExpanded) return null;
  return (
    <button
      ref={backdropRef}
      type="button"
      className="pointer-events-auto fixed inset-x-0 bottom-0 top-[var(--rf-titlebar-h)] z-[109] bg-transparent"
      aria-label={notificationsOpen ? "Close notifications" : "Dismiss now playing"}
      onClick={notificationsOpen ? onCloseNotifications : onCollapse}
    />
  );
}
