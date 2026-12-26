import { useEffect, useRef } from "react";
import { useYieldDevCaptureViewerKeys } from "@/lib/devCaptureViewerStore";
import { OVERLAY_Z_CLASS } from "@/lib/overlayZIndex";
import {
  SettingsModalBtnGhost,
  SettingsModalBtnPrimary,
  SettingsModalBtnSecondary,
  SettingsModalShell,
} from "../../settings/SettingsModalShell";

type Props = { open: boolean; onSave: () => void; onDiscard: () => void; onKeep: () => void };

export function DiscardMarksDialog({ open, onSave, onDiscard, onKeep }: Props) {
  useYieldDevCaptureViewerKeys(open);
  const keepRef = useRef(onKeep);
  keepRef.current = onKeep;
  // The viewer's key owner steps aside while this is open, so Esc is answered here.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      keepRef.current();
    };
    addEventListener("keydown", onKey, { capture: true });
    return () => removeEventListener("keydown", onKey, { capture: true });
  }, [open]);

  return (
    <SettingsModalShell
      open={open}
      onClose={onKeep}
      titleId="rf-discard-marks-title"
      title="Save your marks?"
      description="Leaving now throws away the marks you haven't saved."
      eyebrow={null}
      zIndexClass={OVERLAY_Z_CLASS.confirm}
      maxWidthClass="max-w-md"
      bodyClassName="hidden"
      footer={
        <>
          <SettingsModalBtnGhost onClick={onKeep}>Keep editing</SettingsModalBtnGhost>
          <SettingsModalBtnSecondary onClick={onDiscard}>Discard</SettingsModalBtnSecondary>
          <SettingsModalBtnPrimary onClick={onSave} autoFocus>
            Save
          </SettingsModalBtnPrimary>
        </>
      }
    >
      {null}
    </SettingsModalShell>
  );
}
