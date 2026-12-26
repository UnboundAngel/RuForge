import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";
import * as H from "./history";
import { EMPTY_DOC, type CaptureDoc, type ColorId, type Mark, type WidthId } from "./markTypes";

export type EditorTool = "select" | "pen" | "highlight" | "eraser" | "line" | "arrow" | "rect" | "ellipse" | "text" | "step" | "redact" | "crop";
/** `fill` is rect/ellipse fill and the text background pill. */
export type MarkStyle = { color: ColorId; width: WidthId; fill: boolean; hand: boolean };

type EditorDocState = {
  history: H.History;
  /** Bumps on every history change; React subscribes to this, never to the marks array. */
  version: number;
  selection: ReadonlySet<string>;
  tool: EditorTool;
  style: MarkStyle;
};

export const useEditorDoc = keepAcrossHmr(import.meta.hot, () =>
  create<EditorDocState>(() => ({
    history: H.createHistory(EMPTY_DOC),
    version: 0,
    selection: new Set(),
    tool: "pen",
    style: { color: "red", width: "m", fill: false, hand: true },
  })),
);

const byIdCache = new WeakMap<readonly Mark[], Map<string, Mark>>();
function marksById(marks: readonly Mark[]): Map<string, Mark> {
  let map = byIdCache.get(marks);
  if (!map) {
    map = new Map(marks.map((m) => [m.id, m]));
    byIdCache.set(marks, map);
  }
  return map;
}

export const currentDoc = () => useEditorDoc.getState().history.present;
export const getMark = (id: string) => marksById(currentDoc().marks).get(id);
export const isDocDirty = () => H.isDirty(useEditorDoc.getState().history);

export const mapMarks = (doc: CaptureDoc, ids: ReadonlySet<string>, fn: (m: Mark) => Mark): CaptureDoc => ({
  ...doc,
  marks: doc.marks.map((m) => (ids.has(m.id) ? fn(m) : m)),
});

function setHistory(history: H.History, selection?: ReadonlySet<string>) {
  useEditorDoc.setState((s) => {
    let sel = selection ?? s.selection;
    const byId = marksById(history.present.marks);
    if ([...sel].some((id) => !byId.has(id))) sel = new Set([...sel].filter((id) => byId.has(id)));
    return { history, selection: sel, version: s.version + 1 };
  });
}
const step = (fn: (h: H.History) => H.History) => setHistory(fn(useEditorDoc.getState().history));

export const loadDoc = (doc: CaptureDoc) => setHistory(H.createHistory(doc), new Set());
/** One history entry; after `previewDoc` frames, the whole gesture becomes that one entry. */
export const commitDoc = (doc: CaptureDoc) => step((h) => H.commit(h, doc));
/** Drag frames: no version bump, so React stays at zero commits during a gesture (spec 7.5). */
export const previewDoc = (doc: CaptureDoc) =>
  useEditorDoc.setState((s) => ({ history: H.preview(s.history, doc) }));
export const cancelGesture = () => step(H.cancelGesture);
export const undoDoc = () => step(H.undo);
export const redoDoc = () => step(H.redo);
export const markDocSaved = () => step(H.markSaved);
/** Replaces the newest entry instead of adding one, so a held key's repeats stay one undo step. */
export const amendDoc = (doc: CaptureDoc) => step((h) => ({ ...h, present: doc, future: [], base: null }));

export const addMark = (m: Mark) => commitDoc({ ...currentDoc(), marks: [...currentDoc().marks, m] });

export function removeMarks(ids: ReadonlySet<string>) {
  const doc = currentDoc();
  if (doc.marks.some((m) => ids.has(m.id))) commitDoc({ ...doc, marks: doc.marks.filter((m) => !ids.has(m.id)) });
}

/**
 * Snap (P6): its own entry after the stroke's, so one Ctrl+Z brings the freehand stroke back.
 * `drop` is the shaft of a two-stroke arrow, removed in the same entry so that undo restores both strokes.
 */
export function replaceStroke(id: string, shape: Mark, drop?: string) {
  const doc = currentDoc();
  commitDoc({ ...doc, marks: doc.marks.flatMap((m) => (m.id === id ? shape : m.id === drop ? [] : m)) });
}

export const selectMarks = (ids: Iterable<string>) => useEditorDoc.setState({ selection: new Set(ids) });
export const setTool = (tool: EditorTool) => useEditorDoc.setState({ tool });

/** Under Select, so the new selection can be dragged straight away. */
export function selectAllMarks() {
  const { marks } = currentDoc();
  if (marks.length) useEditorDoc.setState({ tool: "select", selection: new Set(marks.map((m) => m.id)) });
}

/** One entry that also selects `ids` under Select, for pasted and duplicated marks. */
export function commitSelected(doc: CaptureDoc, ids: readonly string[]) {
  useEditorDoc.setState({ tool: "select" });
  setHistory(H.commit(useEditorDoc.getState().history, doc), new Set(ids));
}

function restyle(m: Mark, { fill, ...rest }: Partial<MarkStyle>): Mark {
  const next = { ...m, ...rest } as Mark;
  if (fill === undefined) return next;
  if (next.kind === "rect" || next.kind === "ellipse") return { ...next, fill };
  return next.kind === "text" ? { ...next, bg: fill } : next;
}

/** Sets the default for new marks and restyles the selection as one entry. */
export function setStyle(patch: Partial<MarkStyle>) {
  const { style, selection } = useEditorDoc.getState();
  useEditorDoc.setState({ style: { ...style, ...patch } });
  if (selection.size) commitDoc(mapMarks(currentDoc(), selection, (m) => restyle(m, patch)));
}
