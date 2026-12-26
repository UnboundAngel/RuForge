import { Minus, Plus } from "@/components/icons/blade/icons";
import { motion, useReducedMotion } from "motion/react";
import { exitTransition, motionDuration, overlayFadeTransition, overlayPanelTransition } from "@/lib/overlayMotion";
import { ICON } from "../viewer/ViewerTopBar";
import { editorShortcut } from "./keymap";
import { ToolButton } from "./ToolButton";
import { editorZoom, useEditorZoomReadout } from "./useEditorZoom";

/** Bottom center, where the viewer's counter sits: zoom out, the live percent (click fits), zoom in. */
export function EditorZoomPill() {
  const reduce = useReducedMotion();
  const { percent, fitted } = useEditorZoomReadout();

  return (
    <motion.div
      className="rf-capture-viewer-chrome absolute inset-x-0 bottom-0"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: exitTransition(reduce, overlayFadeTransition) }}
      transition={motionDuration(reduce, overlayPanelTransition)}
    >
      <div className="rf-capture-viewer-pill absolute bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-0.5 p-1">
        <ToolButton bare label="Zoom out" shortcut={editorShortcut("zoomOut")} disabled={fitted} onClick={editorZoom.out}>
          <Minus size={ICON} />
        </ToolButton>
        <button
          type="button"
          className="rf-capture-width text-[13px] font-medium tabular-nums text-stone-100"
          aria-label={`Zoom ${percent}%, fit to window`}
          data-tooltip="Fit to window"
          data-tooltip-shortcut={editorShortcut("zoomFit")}
          onClick={editorZoom.fit}
        >
          {percent}%
        </button>
        <ToolButton bare label="Zoom in" shortcut={editorShortcut("zoomIn")} onClick={editorZoom.in}>
          <Plus size={ICON} />
        </ToolButton>
      </div>
    </motion.div>
  );
}
