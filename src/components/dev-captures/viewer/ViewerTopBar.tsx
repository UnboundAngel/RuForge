import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Copy, Ellipsis, Pencil, Trash2, X } from "lucide-react";
import { menuAnchorPoint } from "@/components/music/musicMenuPlacement";
import { useAutoClear } from "@/hooks/useAutoClear";
import { copyDevCapturePngToClipboard } from "@/lib/copyDevCapturePng";
import { isDevCaptureClip, type DevCaptureEntry } from "@/lib/devCapturesTypes";
import { formatRelativePlayed } from "@/lib/musicRelativeTime";
import { overlayFadeTransition } from "@/lib/overlayMotion";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { HoverMarqueeText } from "../../music/HoverMarqueeText";
import { viewerShortcut, type ViewerAction } from "./viewerKeymap";
import { ViewerMoreMenu } from "./ViewerMoreMenu";

const ICON = 18;

type BtnProps = {
  label: string;
  action?: ViewerAction;
  disabled?: boolean;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  children: ReactNode;
};

function ViewerBtn({ label, action, disabled, onClick, children }: BtnProps) {
  return (
    <button
      type="button"
      className="rf-capture-viewer-btn"
      aria-label={label}
      data-tooltip={label}
      data-tooltip-shortcut={action && !disabled ? viewerShortcut(action) : undefined}
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onClick}
    >
      {children}
    </button>
  );
}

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
    <>
      <div
        className="absolute left-5 top-12 flex h-9 max-w-[40vw] items-baseline gap-2 leading-9"
        onPointerEnter={() => setNameHover(true)}
        onPointerLeave={() => setNameHover(false)}
      >
        <HoverMarqueeText text={entry.name} active={nameHover} slow className="min-w-0 text-[13px] font-medium text-stone-50" />
        <span className="shrink-0 text-[12px] text-[color:var(--text-muted)]">{formatRelativePlayed(entry.modifiedMs)}</span>
      </div>
      <div className="absolute right-5 top-12 flex items-center gap-1">
        <ViewerBtn
          label={clip ? "Drag the clip out instead" : "Copy image"}
          action="copy"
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
              {copied ? <Check size={ICON} strokeWidth={2} /> : <Copy size={ICON} strokeWidth={2} />}
            </motion.span>
          </AnimatePresence>
        </ViewerBtn>
        <ViewerBtn label="Move to trash" action="trash" onClick={onTrash}>
          <Trash2 size={ICON} strokeWidth={2} />
        </ViewerBtn>
        <ViewerBtn label="More" onClick={(e) => setMenuAt(menuAnchorPoint(e.currentTarget, "end"))}>
          <Ellipsis size={ICON} strokeWidth={2} />
        </ViewerBtn>
        <span className="w-2" aria-hidden />
        <ViewerBtn label={clip ? "Clips can't be marked up" : "Mark up"} action="edit" disabled={clip} onClick={onEdit}>
          <Pencil size={ICON} strokeWidth={2} />
        </ViewerBtn>
        <ViewerBtn label="Close" action="close" onClick={onClose}>
          <X size={ICON} strokeWidth={2} />
        </ViewerBtn>
      </div>
      <ViewerMoreMenu entry={entry} anchor={menuAt} onTrash={onTrash} onClose={() => setMenuAt(null)} />
    </>
  );
}
