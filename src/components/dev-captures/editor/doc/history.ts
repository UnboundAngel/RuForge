import type { CaptureDoc } from "./markTypes";

const MAX_PAST = 200;

/** `base` is the doc a gesture started from while `preview` streams drag frames; the gesture lands as one entry. */
export type History = {
  past: readonly CaptureDoc[];
  present: CaptureDoc;
  future: readonly CaptureDoc[];
  saved: CaptureDoc;
  base: CaptureDoc | null;
};

export const createHistory = (doc: CaptureDoc): History => ({ past: [], present: doc, future: [], saved: doc, base: null });

export const isDirty = (h: History) => h.present !== h.saved;

export const preview = (h: History, doc: CaptureDoc): History => ({ ...h, present: doc, base: h.base ?? h.present });

export const cancelGesture = (h: History): History => (h.base ? { ...h, present: h.base, base: null } : h);

export function commit(h: History, doc: CaptureDoc): History {
  const prev = h.base ?? h.present;
  if (doc === prev) return { ...h, present: doc, base: null };
  return { ...h, past: [...h.past, prev].slice(-MAX_PAST), present: doc, future: [], base: null };
}

/** Mid-gesture, Ctrl+Z only drops the gesture. */
export function undo(h: History): History {
  if (h.base) return cancelGesture(h);
  const prev = h.past[h.past.length - 1];
  if (!prev) return h;
  return { ...h, past: h.past.slice(0, -1), present: prev, future: [h.present, ...h.future] };
}

export function redo(h: History): History {
  const [next, ...rest] = h.future;
  if (!next || h.base) return h;
  return { ...h, past: [...h.past, h.present].slice(-MAX_PAST), present: next, future: rest };
}

export const markSaved = (h: History): History => ({ ...h, saved: h.present });
