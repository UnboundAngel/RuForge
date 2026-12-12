import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { usePopoverDismiss } from "@/hooks/usePopoverDismiss";
import { OVERLAY_Z_CLASS } from "@/lib/overlayZIndex";
import { motionDuration, overlayPanelTransition } from "@/lib/overlayMotion";
import { Switch } from "@/components/ui/Switch";
import { MusicMenuPanel } from "./musicMenuUi";

const PAD = 10;
const GAP = 12;

/**
 * A player bar control panel opened from the ⋯ menu (equalizer, crossfade, speed): title with an
 * on switch or `headerEnd`, then the control. Opens upward from `anchorRef`, right edge on its right edge.
 */
export function MusicQuickPopover({
  open,
  onClose,
  anchorRef,
  title,
  enabled,
  onEnabledChange,
  headerEnd,
  width,
  children,
}: {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<HTMLElement | null>;
  title: string;
  enabled?: boolean;
  onEnabledChange?: (on: boolean) => void;
  headerEnd?: ReactNode;
  width: number;
  children: ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const panelRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; bottom: number } | null>(null);

  // Pinned by its bottom edge, so rows coming and going grow the panel upward.
  useLayoutEffect(() => {
    const t = anchorRef.current?.getBoundingClientRect();
    if (!open || !t) {
      setPlace(null);
      return;
    }
    const left = Math.min(Math.max(t.right - width, PAD), window.innerWidth - width - PAD);
    setPlace({ left, bottom: Math.max(PAD, window.innerHeight - t.top + GAP) });
  }, [open, anchorRef, width]);

  usePopoverDismiss(open, onClose, [panelRef, anchorRef]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={panelRef}
          role="dialog"
          aria-label={title}
          // Portaled out of the Music shell, so it carries the Music palette itself.
          data-music-mode="true"
          className={`rf-music-quick fixed ${OVERLAY_Z_CLASS.menus}`}
          style={{ width, left: place?.left ?? 0, bottom: place?.bottom ?? 0, visibility: place ? "visible" : "hidden" }}
          initial={{ opacity: 0, y: 8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.98 }}
          transition={motionDuration(reduceMotion, overlayPanelTransition)}
        >
          <MusicMenuPanel className="p-4">
            <div className="flex min-h-6 items-center justify-between pb-3">
              <span className="text-[14px] font-semibold text-stone-100">{title}</span>
              {onEnabledChange ? (
                <Switch size="sm" checked={!!enabled} onChange={onEnabledChange} label={title} />
              ) : (
                headerEnd
              )}
            </div>
            {children}
          </MusicMenuPanel>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
