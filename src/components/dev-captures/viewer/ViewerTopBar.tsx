import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Copy, Ellipsis, Pencil, Trash2, X } from "@/components/icons/blade/icons";
import { menuAnchorPoint } from "@/components/music/musicMenuPlacement";
import { useAutoClear } from "@/hooks/useAutoClear";
import { copyDevCapturePngToClipboard } from "@/lib/copyDevCapturePng";
import { isDevCaptureClip, type DevCaptureEntry } from "@/lib/devCapturesTypes";
import { formatRelativePlayed } from "@/lib/musicRelativeTime";
import { overlayFadeTransition } from "@/lib/overlayMotion";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { HoverMarqueeText } from "../../music/HoverMarqueeText";
import { ToolButton } from "../editor/ToolButton";
import { viewerShortcut } from "./viewerKeymap";
import { ViewerMoreMenu } from "./ViewerMoreMenu";

export const ICON = 18;

/** Copies the PNG; the icon turns into a check for a moment instead of a toast. */
export async function copyCapture(name: string, setCopied: (v: boolean) => void) {
  try {
    await copyDevCapturePngToClipboard(name);
    setCopied(true);
  } catch (e) {
    useRuforgeStore.getState().notify(`Couldn't copy the shot: ${String(e)}`, "error");
  }
}

type Props = {
  entry: DevCaptureEntry;
  copied: boolean;
  setCopied: React.Dispatch<React.SetStateAction<boolean>>;
  onTrash: () => void;
  onEdit: () => void;
  onClose: () => void;
};

export function ViewerTopBar({ entry, copied, setCopied, onTrash, onEdit, onClose }: Props) {
  const clip = isDevCaptureClip(entry.name);
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  const [nameHover, setNameHover] = useState(false);
  useAutoClear(copied, setCopied, false, 1200);

  return (
    // One row so the name shrinks before it can run under the actions; empty space stays click-through to the backdrop.
    <div className="pointer-events-none absolute inset-x-5 top-12 flex items-center justify-between gap-4">
      <div
        className="pointer-events-auto flex h-9 min-w-0 max-w-[40vw] items-baseline gap-2 leading-9"
        onPointerEnter={() => setNameHover(true)}
        onPointerLeave={() => setNameHover(false)}
      >
        <HoverMarqueeText text={entry.name} active={nameHover} slow className="min-w-0 text-[13px] font-medium text-stone-50" />
        <span className="shrink-0 text-[12px] text-[color:var(--text-muted)]">{formatRelativePlayed(entry.modifiedMs)}</span>
      </div>
      <div className="pointer-events-auto flex shrink-0 items-center gap-1">
        <ToolButton
          label={clip ? "Drag the clip out instead" : "Copy image"}
          shortcut={viewerShortcut("copy")}
          disabled={clip}
          onClick={() => void copyCapture(entry.name, setCopied)}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={copied ? "check" : "copy"}
              className="flex"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={overlayFadeTransition}
            >
              {copied ? <Check size={ICON} /> : <Copy size={ICON} />}
            </motion.span>
          </AnimatePresence>
        </ToolButton>
        <ToolButton label="Move to trash" shortcut={viewerShortcut("trash")} onClick={onTrash}>
          <Trash2 size={ICON} />
        </ToolButton>
        <ToolButton label="More" expanded={menuAt != null} onClick={(e) => setMenuAt(menuAnchorPoint(e.currentTarget, "end"))}>
          <Ellipsis size={ICON} />
        </ToolButton>
        <span className="w-2" aria-hidden />
        <ToolButton label={clip ? "Clips can't be marked up" : "Mark up"} shortcut={viewerShortcut("edit")} disabled={clip} onClick={onEdit}>
          <Pencil size={ICON} />
        </ToolButton>
        <ToolButton label="Close" shortcut={viewerShortcut("close")} onClick={onClose}>
          <X size={ICON} />
        </ToolButton>
      </div>
      <ViewerMoreMenu entry={entry} anchor={menuAt} onTrash={onTrash} onClose={() => setMenuAt(null)} />
    </div>
  );
}
