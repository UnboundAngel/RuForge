import { useEffect, useRef, type ReactNode } from "react";
import { m } from "motion/react";
import { useDetentSheet } from "../../motion";
import "./sheet.css";

type Props = {
  open: boolean;
  onClose: () => void;
  /** The dialog's accessible name. */
  label: string;
  /** Fractions of the panel's height on screen, smallest first. */
  detents?: readonly number[];
  kind?: "full" | "medium" | "short";
  /** Extra class on the root, for z-order and the panel's own size. */
  className?: string;
  children: ReactNode;
};

/**
 * The one bottom sheet every drawer uses. Drag it from anywhere: lists inside scroll until they
 * reach the top, then pulling down moves the sheet. The grabber steps through the detents. The
 * scrim catches every tap behind the sheet and the closed sheet is inert, so nothing taps through.
 */
export function Sheet({ open, onClose, label, detents, kind, className, children }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const sheet = useDetentSheet(panelRef, { open, onClose, detents, kind });

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    if (open) el.removeAttribute("inert");
    else el.setAttribute("inert", "");
  }, [open]);

  return (
    <div ref={rootRef} className={`ph-sheet${open ? " ph-sheet--open" : ""}${className ? ` ${className}` : ""}`} aria-hidden={!open}>
      <m.button type="button" className="ph-sheet-scrim" aria-label={`Close ${label}`} tabIndex={-1} style={{ opacity: sheet.dim }} onClick={onClose} />
      <m.div ref={panelRef} className="ph-sheet-panel" role="dialog" aria-label={label} style={sheet.panelStyle}>
        <button type="button" className="ph-sheet-grabber" aria-label={detents && detents.length > 1 ? "Resize" : `Close ${label}`} onClick={sheet.cycle} />
        {children}
      </m.div>
    </div>
  );
}
