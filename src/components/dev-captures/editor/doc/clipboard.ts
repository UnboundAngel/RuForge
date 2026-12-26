import type { Size } from "../../viewer/viewerLayout";
import { markBounds } from "../hit/gridIndex";
import { unionBox } from "../tools/geom";
import { translate } from "../tools/handles";
import { amendDoc, commitDoc, commitSelected, currentDoc, mapMarks, useEditorDoc } from "./editorDocStore";
import { newMarkId, sizeUnit, type CaptureDoc, type Mark } from "./markTypes";

/** Spec K.2: each paste lands this many image px further down and right than the last. */
const PASTE_STEP = 16;

/** Module scope, so marks copied on one shot paste onto the next. */
let clip: { marks: readonly Mark[]; pastes: number } | null = null;
let nudged: { doc: CaptureDoc; selection: ReadonlySet<string> } | null = null;

/** Doc order, so copies stack the way the originals do. */
function selectedMarks(): readonly Mark[] {
  const { selection } = useEditorDoc.getState();
  return selection.size ? currentDoc().marks.filter((m) => selection.has(m.id)) : [];
}

/** False with nothing selected, so the caller copies the image instead. */
export function copyMarks(): boolean {
  const marks = selectedMarks();
  if (marks.length) clip = { marks, pastes: 0 };
  return marks.length > 0;
}

/** The offset shrinks to the room left before the image edge, never below zero, so copies stay on the image. */
function placeCopies(marks: readonly Mark[], d: number, size: Size) {
  const b = unionBox(marks.map((m) => markBounds(m, sizeUnit(size.w, size.h))));
  if (!b) return;
  const dx = Math.min(d, Math.max(0, size.w - b.x - b.w));
  const dy = Math.min(d, Math.max(0, size.h - b.y - b.h));
  const copies = marks.map((m) => ({ ...translate(m, dx, dy), id: newMarkId() }));
  const doc = currentDoc();
  commitSelected({ ...doc, marks: [...doc.marks, ...copies] }, copies.map((m) => m.id));
}

export function pasteMarks(size: Size) {
  if (!clip) return;
  clip.pastes += 1;
  placeCopies(clip.marks, PASTE_STEP * clip.pastes, size);
}

export const duplicateMarks = (size: Size) => placeCopies(selectedMarks(), PASTE_STEP, size);

/** A held arrow is one undo entry: repeats fold into the entry its first press made, unless anything changed in between. */
export function nudgeMarks(dx: number, dy: number, repeat: boolean): boolean {
  const { selection, history } = useEditorDoc.getState();
  if (!selection.size) return false;
  const doc = mapMarks(history.present, selection, (m) => translate(m, dx, dy));
  if (repeat && nudged?.doc === history.present && nudged.selection === selection) amendDoc(doc);
  else commitDoc(doc);
  nudged = { doc, selection };
  return true;
}
