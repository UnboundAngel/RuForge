import { useCallback, useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { isSaved, isSaving, toggleSaved } from "./offlineStore";
import type { CompanionItem } from "./types";

type NoticeAction = { label: string; run: () => void };
/** `id` changes on every flash so a repeat of the same text still slides in again. */
export type Notice = { id: number; text: string; action?: NoticeAction };
type Flash = (message: string, action?: NoticeAction) => void;

/** The bottom notice: one message at a time, gone after a few seconds. */
export function useFlash(): [Notice | null, Flash] {
  const [notice, setNotice] = useState<Notice | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flash = useCallback<Flash>((text, action) => {
    setNotice((prev) => ({ id: (prev?.id ?? 0) + 1, text, action }));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(null), 3500);
  }, []);
  return [notice, flash];
}

type Add = (item: CompanionItem) => void;
let handler: Add | null = null;
let flashFn: Flash | null = null;

/** Spotify's swipe right: the song plays after the current one and after anything queued before it. */
export function addToQueue(item: CompanionItem): void {
  handler?.(item);
}

/** Spotify's swipe left saves; here that is a download to this phone, and a second swipe undoes it. */
export function saveFromSwipe(item: CompanionItem): void {
  const message = isSaving(item.id) ? "Download cancelled" : isSaved(item.id) ? "Removed from this phone" : null;
  void toggleSaved(item);
  if (message) flashFn?.(message);
}

/** Inserts `item` after the current song plus `added` songs queued during it, moving it if it was already in the list. */
function queueAfter(list: CompanionItem[], item: CompanionItem, activeId: string, added: number): CompanionItem[] {
  const without = list.filter((i) => i.id !== item.id);
  const at = without.findIndex((i) => i.id === activeId);
  const pos = Math.min(without.length, at + 1 + added);
  return [...without.slice(0, pos), item, ...without.slice(pos)];
}

type Deps = {
  activeId: string | null;
  setPlaylist: Dispatch<SetStateAction<CompanionItem[]>>;
  unshuffledRef: MutableRefObject<CompanionItem[] | null>;
  playItem: (item: CompanionItem, list: CompanionItem[]) => Promise<void>;
  flash: Flash;
  openQueue: () => void;
};

export function useQueueAdds({ activeId, setPlaylist, unshuffledRef, playItem, flash, openQueue }: Deps): void {
  // Songs queued during the current one keep their order instead of each jumping ahead of the last.
  const added = useRef(0);
  useEffect(() => {
    added.current = 0;
  }, [activeId]);

  useEffect(() => {
    flashFn = flash;
    handler = (item) => {
      if (!activeId) {
        void playItem(item, [item]);
        return;
      }
      if (item.id === activeId) {
        flash("Already playing");
        return;
      }
      const count = added.current;
      added.current += 1;
      setPlaylist((list) => queueAfter(list, item, activeId, count));
      const original = unshuffledRef.current;
      if (original) unshuffledRef.current = [...original.filter((i) => i.id !== item.id), item];
      flash("Added to queue", { label: "Open", run: openQueue });
    };
    return () => {
      handler = null;
      flashFn = null;
    };
  }, [activeId, setPlaylist, unshuffledRef, playItem, flash, openQueue]);
}
