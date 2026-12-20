import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";
import type { MediaFile } from "@/types";
import {
  IMPORT_SESSION_KEY,
  type SavedImportSession,
  restoreImportSession,
  serializeImportSession,
} from "./importPersist";
import type { ImportTrack } from "./parseImport";
import type { MatchBucket, ScoredCandidate } from "./scoreMatches";

type ImportRowState = "waiting" | "searching" | "done" | "failed";

export type ImportRow = {
  source: ImportTrack;
  state: ImportRowState;
  /** Already downloaded; saved by path, no download. */
  library: MediaFile | null;
  candidates: ScoredCandidate[];
  /** Index into `candidates`; ignored when `library` is set. */
  choice: number;
  bucket: MatchBucket | "library";
  include: boolean;
};

export type ImportSession = {
  open: boolean;
  phase: "paste" | "review";
  name: string;
  /** Playlist this import adds to, picked from that playlist's menu; null makes a new one. */
  targetId: string | null;
  rows: ImportRow[];
  /** Summary of what the parser dropped or merged, shown above the list. */
  notes: string[];
  /** Matching stopped early (yt-dlp failing); remaining rows stay unmatched. */
  stopped: string | null;
  runId: number;
  /** The paste box, kept here so closing the modal doesn't lose a long reply. */
  draft: string;
  draftError: string | null;
};

function readSaved(): SavedImportSession | null {
  try {
    return restoreImportSession(localStorage.getItem(IMPORT_SESSION_KEY));
  } catch {
    return null;
  }
}

const saved = readSaved();

// The listeners live in the factory so a re-run module copy does not stack a second set on the kept store.
export const useImportSession = keepAcrossHmr(import.meta.hot, () => {
  const store = create<ImportSession>(() => ({
    open: false,
    phase: "paste",
    name: "",
    targetId: null,
    rows: [],
    notes: [],
    stopped: null,
    runId: 0,
    draft: "",
    draftError: null,
    ...saved,
  }));
  store.subscribe(schedulePersist);
  if (typeof window !== "undefined") window.addEventListener("pagehide", persistNow);
  return store;
});

/** Row results land every few seconds; a short debounce keeps a 1000-row list from rewriting per row. */
const PERSIST_DEBOUNCE_MS = 500;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function persistNow(): void {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = null;
  try {
    const raw = serializeImportSession(useImportSession.getState());
    if (raw) localStorage.setItem(IMPORT_SESSION_KEY, raw);
    else localStorage.removeItem(IMPORT_SESSION_KEY);
  } catch {
    /* quota or no storage: the session still works, it just won't survive a refresh */
  }
}

function schedulePersist(s: ImportSession, prev: ImportSession): void {
  if (
    s.rows === prev.rows &&
    s.draft === prev.draft &&
    s.name === prev.name &&
    s.targetId === prev.targetId &&
    s.phase === prev.phase &&
    s.stopped === prev.stopped
  ) {
    return;
  }
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(persistNow, PERSIST_DEBOUNCE_MS);
}
