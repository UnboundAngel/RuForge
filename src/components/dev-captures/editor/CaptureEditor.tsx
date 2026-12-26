import { useEffect, useRef, useState, type RefObject } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { motion, useIsPresent, useReducedMotion } from "motion/react";
import { copyDevCapturePngBytesToClipboard } from "@/lib/copyDevCapturePng";
import { readDevCaptureMarks, writeDevCaptureMarks, writeDevCapturePng } from "@/lib/devCaptureIpc";
import { notifyDevCapturesChanged } from "@/lib/devCapturesEvents";
import {
  guardDevCaptureEdit,
  leaveDevCaptureEditor,
  navigateDevCapture,
  openDevCaptureByName,
  setDevCaptureEditGuard,
  setDevCaptureViewerMode,
  useDevCaptureViewer,
} from "@/lib/devCaptureViewerStore";
import { isDevCaptureClip, type DevCaptureEntry } from "@/lib/devCapturesTypes";
import type { HotkeyChord } from "@/lib/hotkeys";
import { exitTransition, motionDuration, overlayFadeTransition, overlayPanelTransition } from "@/lib/overlayMotion";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useViewerKeys } from "../viewer/useViewerKeys";
import type { Rect, Size } from "../viewer/viewerLayout";
import { DiscardMarksDialog } from "./DiscardMarksDialog";
import { copyMarks, duplicateMarks, nudgeMarks, pasteMarks } from "./doc/clipboard";
import {
  cancelGesture,
  currentDoc,
  isDocDirty,
  loadDoc,
  markDocSaved,
  redoDoc,
  removeMarks,
  selectAllMarks,
  selectMarks,
  setStyle,
  setTool,
  undoDoc,
  useEditorDoc,
} from "./doc/editorDocStore";
import { isDirty } from "./doc/history";
import { EMPTY_DOC, parseDoc, serializeDoc, WIDTH_IDS, type CaptureDoc } from "./doc/markTypes";
import { EditorCanvas } from "./EditorCanvas";
import { EditorToolbar } from "./EditorToolbar";
import { EditorZoomPill } from "./EditorZoomPill";
import { editorKeyFor, type EditorAction } from "./keymap";
import { exportImage } from "./render/exportImage";
import { applyCrop } from "./tools/crop";
import { editorZoom } from "./useEditorZoom";

type SaveMode = "overwrite" | "copy";

/** Re-editing draws on the untouched original with the sidecar marks, so saved marks stay editable. */
async function loadBase(entry: DevCaptureEntry): Promise<{ src: string; doc: CaptureDoc }> {
  const png = { src: `${convertFileSrc(entry.path)}?v=${entry.modifiedMs}`, doc: EMPTY_DOC };
  if (!entry.originalPath || !entry.hasMarks) return png;
  const doc = parseDoc((await readDevCaptureMarks(entry.name).catch(() => null)) ?? "");
  return doc ? { src: `${convertFileSrc(entry.originalPath)}?v=${entry.modifiedMs}`, doc } : png;
}

/** The decoded original's size, not the viewer's: on re-edit the shot on screen is the cropped export, smaller than it. */
async function decodeSize(src: string): Promise<Size> {
  const img = new Image();
  img.src = src;
  await img.decode();
  return { w: img.naturalWidth, h: img.naturalHeight };
}

const leave = () => guardDevCaptureEdit(leaveDevCaptureEditor);

/** Esc cascade: the open gesture, then the selection, then the editor. The text editor handles its own Esc. */
function escape() {
  const { history, selection } = useEditorDoc.getState();
  if (history.base) cancelGesture();
  else if (selection.size) selectMarks([]);
  else leave();
}

function stepWidth(d: -1 | 1) {
  const next = WIDTH_IDS[WIDTH_IDS.indexOf(useEditorDoc.getState().style.width) + d];
  if (next) setStyle({ width: next });
}

/** Spec K.2: the flattened export, never written to disk. */
async function copyImage(src: string | null) {
  if (!src) return;
  const notify = useRuforgeStore.getState().notify;
  try {
    await copyDevCapturePngBytesToClipboard(await exportImage(src, currentDoc()));
    notify("Copied the shot with its marks", "info");
  } catch (e) {
    notify(`Couldn't copy the image: ${String(e)}`, "error");
  }
}

/** A clip has no markup, so landing on one drops back to viewing it. */
function stepShot(d: number) {
  const { list, index } = useDevCaptureViewer.getState();
  const next = list[index + d];
  if (next && navigateDevCapture(index + d) && isDevCaptureClip(next.name)) setDevCaptureViewerMode("view");
}

type KeyCtx = { chord: HotkeyChord; repeat: boolean; size: Size; src: string | null };
const ARROWS: Partial<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** With nothing selected, Left and Right page through the shots like the viewer, behind the discard guard. */
function nudge({ chord, repeat }: KeyCtx, d: number) {
  const [x, y] = ARROWS[chord.slice(chord.lastIndexOf("+") + 1)] ?? [0, 0];
  if (!nudgeMarks(x * d, y * d, repeat) && x) guardDevCaptureEdit(() => stepShot(x));
}

const ACTIONS: Record<Exclude<EditorAction, "save" | "saveCopy">, (k: KeyCtx) => void> = {
  undo: undoDoc,
  redo: redoDoc,
  delete: () => removeMarks(useEditorDoc.getState().selection),
  escape,
  widthDown: () => stepWidth(-1),
  widthUp: () => stepWidth(1),
  fill: () => setStyle({ fill: !useEditorDoc.getState().style.fill }),
  copy: (k) => {
    if (!copyMarks()) void copyImage(k.src);
  },
  copyImage: (k) => void copyImage(k.src),
  paste: (k) => pasteMarks(k.size),
  duplicate: (k) => duplicateMarks(k.size),
  selectAll: selectAllMarks,
  nudge: (k) => nudge(k, 1),
  nudgeFar: (k) => nudge(k, 10),
  zoomIn: editorZoom.in,
  zoomOut: editorZoom.out,
  zoomFit: editorZoom.fit,
  zoom100: editorZoom.actual,
  applyCrop,
  pan: editorZoom.hold,
};

type Props = { entry: DevCaptureEntry; fit: Rect; rootRef: RefObject<HTMLElement | null> };

export function CaptureEditor({ entry, fit, rootRef }: Props) {
  const present = useIsPresent();
  const reduce = useReducedMotion();
  const [base, setBase] = useState<{ src: string; nat: Size } | null>(null);
  const src = base?.src ?? null;
  const [pending, setPending] = useState<{ then: () => void } | null>(null);
  const [saving, setSaving] = useState(false);
  const dirty = useEditorDoc((s) => isDirty(s.history));
  const tool = useEditorDoc((s) => s.tool);
  const count = useEditorDoc((s) => s.history.present.marks.length);
  // The host keys the editor by name, so a list refresh mid-edit never reloads the doc.
  const first = useRef(entry).current;

  useEffect(() => {
    let cancelled = false;
    void loadBase(first)
      .then(async ({ src: url, doc }) => ({ url, doc, nat: await decodeSize(url) }))
      .then(
        ({ url, doc, nat }) => {
          if (cancelled) return;
          loadDoc(doc);
          setBase({ src: url, nat });
        },
        // A shot that will not decode (deleted, corrupt) would otherwise sit as a blank stage.
        (e: unknown) => {
          if (cancelled) return;
          useRuforgeStore.getState().notify(`Couldn't open the shot for markup: ${String(e)}`, "error");
          leaveDevCaptureEditor();
        },
      );
    return () => {
      cancelled = true;
    };
  }, [first]);

  useEffect(() => {
    if (!present) return;
    setDevCaptureEditGuard((then) => (isDocDirty() ? setPending({ then }) : then()));
    return () => setDevCaptureEditGuard(null);
  }, [present]);

  const save = async (mode: SaveMode): Promise<string | null> => {
    if (!src || saving || !isDocDirty()) return null;
    setSaving(true);
    const doc = currentDoc();
    try {
      const out = await writeDevCapturePng(entry.name, await exportImage(src, doc), mode);
      // A copy has no original next to it, so its sidecar would draw the marks twice on re-edit.
      if (mode === "overwrite") await writeDevCaptureMarks(entry.name, serializeDoc(doc));
      if (currentDoc() === doc) markDocSaved();
      notifyDevCapturesChanged();
      return out.name;
    } catch (e) {
      useRuforgeStore.getState().notify(`Couldn't save the marks: ${String(e)}`, "error");
      return null;
    } finally {
      setSaving(false);
    }
  };
  const saveAndLeave = async () => {
    if (await save("overwrite")) leaveDevCaptureEditor();
  };
  const saveCopy = async () => {
    const name = await save("copy");
    const origin = useDevCaptureViewer.getState().origin ?? { kind: "menu" };
    if (name) await openDevCaptureByName(name, origin, { mode: "view" });
  };

  const onKey = (chord: HotkeyChord, repeat: boolean) => {
    const k = editorKeyFor(chord, repeat);
    if (!k) return false;
    if (k.kind === "tool") setTool(k.tool);
    else if (k.kind === "color") setStyle({ color: k.color });
    else if (k.action === "save") void saveAndLeave();
    else if (k.action === "saveCopy") void saveCopy();
    else if (base) ACTIONS[k.action]({ chord, repeat, size: base.nat, src: base.src });
    return true;
  };
  useViewerKeys(present, rootRef, onKey);

  const settle = async (run: "save" | "discard" | "keep") => {
    const then = pending?.then;
    setPending(null);
    if (run === "keep") return rootRef.current?.focus({ preventScroll: true });
    if (run === "discard" || (await save("overwrite"))) then?.();
  };

  const fade = { transition: motionDuration(reduce, overlayFadeTransition), exit: { opacity: 0, transition: exitTransition(reduce, overlayFadeTransition) } };
  return (
    <>
      <motion.div
        className="absolute"
        style={{ left: fit.x, top: fit.y, width: fit.w, height: fit.h }}
        data-rf-editor-stage
        data-marks-count={count}
        data-dirty={dirty || undefined}
        data-tool={tool}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        {...fade}
      >
        {base ? <EditorCanvas src={base.src} nat={base.nat} /> : null}
      </motion.div>
      <motion.div
        className="rf-capture-viewer-chrome absolute inset-x-0 top-0"
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        {...fade}
        transition={motionDuration(reduce, overlayPanelTransition)}
      >
        <EditorToolbar dirty={dirty} saving={saving} onSave={() => void saveAndLeave()} onClose={leave} />
      </motion.div>
      <EditorZoomPill />
      <DiscardMarksDialog
        open={pending != null}
        onSave={() => void settle("save")}
        onDiscard={() => void settle("discard")}
        onKeep={() => void settle("keep")}
      />
    </>
  );
}
