import { useState } from "react";
import { Ellipsis, Loader2, Redo2, Shapes, Undo2, X } from "@/components/icons/blade/icons";
import { menuAnchorPoint } from "@/components/music/musicMenuPlacement";
import { useAutoClear } from "@/hooks/useAutoClear";
import { ICON } from "../viewer/ViewerTopBar";
import { CanvasBgBar } from "./CanvasBgBar";
import { redoDoc, undoDoc, useEditorDoc, type EditorTool } from "./doc/editorDocStore";
import { MARK_COLORS } from "./doc/markTypes";
import { editorShortcut, TOOLS, type ToolDef } from "./keymap";
import { RedactModeBar } from "./RedactModeBar";
import { STYLE_POPOVER_W, StylePopover, widthSamplePx } from "./StylePopover";
import { ToolButton } from "./ToolButton";
import { ToolMenu, ToolToggle } from "./ToolMenu";

const T = Object.fromEntries(TOOLS.map((t) => [t.id, t])) as Record<EditorTool, ToolDef>;
const SHAPES = [[T.rect, T.ellipse, T.line]];
const MORE = [[T.eraser, T.step]];
/** Under 760px only Select, Pen and Highlighter stay out; every key still works. */
const NARROW_MORE = [[T.arrow, ...SHAPES[0]!, T.text], [T.redact, T.crop], ...MORE];
/** Saves faster than this never flash a spinner. */
const SPINNER_DELAY_MS = 150;

function SaveButton({ dirty, saving, onSave }: { dirty: boolean; saving: boolean; onSave: () => void }) {
  const [quick, setQuick] = useState(true);
  useAutoClear(saving, setQuick, false, SPINNER_DELAY_MS);
  if (!saving && !quick) setQuick(true);
  const busy = saving && !quick;

  // Native disabled while saving: aria-disabled dims the button, and the spinner needs the full accent fill.
  return (
    <button
      type="button"
      className="rf-capture-save relative"
      data-tooltip="Save"
      data-tooltip-shortcut={editorShortcut("save")}
      aria-disabled={!dirty || undefined}
      disabled={saving}
      aria-busy={saving || undefined}
      onClick={dirty ? onSave : undefined}
    >
      <span className={busy ? "invisible" : undefined}>Save</span>
      {busy ? (
        <Loader2
          size={14}
          aria-hidden
          className="absolute inset-0 m-auto animate-[spin_0.9s_ease-in-out_infinite] motion-reduce:animate-none"
        />
      ) : null}
    </button>
  );
}

type Props = { dirty: boolean; saving: boolean; onSave: () => void; onClose: () => void };

/** Top right, where the viewer's actions sit: tools, ink style, undo/redo, Save, leave. */
export function EditorToolbar({ dirty, saving, onSave, onClose }: Props) {
  const tool = useEditorDoc((s) => s.tool);
  const style = useEditorDoc((s) => s.style);
  const canUndo = useEditorDoc((s) => s.history.past.length > 0);
  const canRedo = useEditorDoc((s) => s.history.future.length > 0);
  const [styleAt, setStyleAt] = useState<{ x: number; y: number } | null>(null);

  return (
    <div className="rf-capture-viewer-pill absolute right-5 top-12 flex items-center gap-3 p-1.5">
      <ToolToggle t={T.select} tool={tool} />
      <div className="flex gap-0.5">
        <ToolToggle t={T.pen} tool={tool} />
        <ToolToggle t={T.highlight} tool={tool} />
      </div>
      <div className="flex gap-0.5 max-[760px]:hidden">
        <ToolToggle t={T.arrow} tool={tool} />
        <ToolMenu label="Shapes" sections={SHAPES} tool={tool} Icon={Shapes} quick />
        <ToolToggle t={T.text} tool={tool} />
      </div>
      <div className="flex gap-0.5 max-[760px]:hidden">
        <ToolToggle t={T.redact} tool={tool} />
        <ToolToggle t={T.crop} tool={tool} />
        <ToolMenu label="More tools" sections={MORE} tool={tool} Icon={Ellipsis} />
      </div>
      <div className="min-[760px]:hidden">
        <ToolMenu label="More tools" sections={NARROW_MORE} tool={tool} Icon={Ellipsis} />
      </div>
      <ToolButton bare label="Ink style" expanded={styleAt != null} onClick={(e) => setStyleAt(menuAnchorPoint(e.currentTarget, "end", STYLE_POPOVER_W))}>
        <span className="flex flex-col items-center gap-[3px]">
          <span className="size-[18px] rounded-full" style={{ background: MARK_COLORS[style.color] }} />
          <span className="w-[18px] rounded-full bg-current" style={{ height: widthSamplePx(style.width) }} />
        </span>
      </ToolButton>
      <div className="flex gap-0.5">
        <ToolButton bare label="Undo" shortcut={editorShortcut("undo")} disabled={!canUndo} onClick={undoDoc}>
          <Undo2 size={ICON} />
        </ToolButton>
        <ToolButton bare label="Redo" shortcut={editorShortcut("redo")} disabled={!canRedo} onClick={redoDoc}>
          <Redo2 size={ICON} />
        </ToolButton>
      </div>
      <SaveButton dirty={dirty} saving={saving} onSave={onSave} />
      <ToolButton bare label="Close markup" shortcut={editorShortcut("escape")} onClick={onClose}>
        <X size={ICON} />
      </ToolButton>
      <StylePopover anchor={styleAt} onClose={() => setStyleAt(null)} />
      <RedactModeBar hidden={styleAt != null || tool === "crop"} />
      <CanvasBgBar show={styleAt == null && tool === "crop"} />
    </div>
  );
}
