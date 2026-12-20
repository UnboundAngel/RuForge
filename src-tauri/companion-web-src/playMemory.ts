import { useEffect, useRef } from "react";
import { readLS, writeLS } from "./playerPrefs";
import type { CompanionItem } from "./types";
import { fetchProgress } from "./api";
import { pickResume, readLocalProgress } from "./sideData";

const PLAY_KEY = "rf_companion_playing";

type Saved = { id: string; ids: string[]; context: string; at: number };

function readSaved(): Saved | null {
  try {
    const v = JSON.parse(readLS(PLAY_KEY, "null")) as Saved | null;
    return v && typeof v.id === "string" && Array.isArray(v.ids) ? v : null;
  } catch {
    return null;
  }
}

let resumeOnce: { id: string; at: number } | null = null;

/** The position a restored track left off at, handed out once on its first play. */
function takeRestoredPosition(id: string): number {
  const r = resumeOnce;
  resumeOnce = null;
  return r && r.id === id ? r.at : 0;
}

const RESUME_MIN_SECS = 5;
const RESUME_TAIL_SECS = 10;

/** Where a new item starts: videos pick up saved progress unless barely started or nearly done; audio starts at 0
 * unless it is the track restored after a reload. */
export async function resumePosition(item: CompanionItem, video: boolean): Promise<number> {
  if (!video) return takeRestoredPosition(item.id);
  const [remote, local] = await Promise.all([fetchProgress(item.id), readLocalProgress(item.id)]);
  const p = pickResume(local, remote);
  if (!p || p.positionSecs < RESUME_MIN_SECS) return 0;
  const dur = p.durationSecs || item.durationSecs || 0;
  return dur > 0 && p.positionSecs > dur - RESUME_TAIL_SECS ? 0 : p.positionSecs;
}

type Options = {
  items: CompanionItem[];
  activeId: string | null;
  playlist: CompanionItem[];
  context: string;
  media: () => HTMLMediaElement | null;
  /** Puts a track back in the mini player, paused and unloaded, so nothing plays until a tap. */
  prime: (item: CompanionItem, list: CompanionItem[], context: string) => void;
};

/**
 * iOS relaunches a backgrounded home screen app cold, and a new build reloads the page, so the
 * now-playing track is kept by id with its spot and restored paused once the catalog is in.
 */
export function usePlayMemory({ items, activeId, playlist, context, media, prime }: Options) {
  const restored = useRef(false);
  const live = useRef({ activeId, playlist, context, media });
  useEffect(() => {
    live.current = { activeId, playlist, context, media };
  });

  useEffect(() => {
    if (restored.current || items.length === 0) return;
    restored.current = true;
    const saved = readSaved();
    if (activeId || !saved) return;
    const byId = new Map(items.map((i) => [i.id, i]));
    const item = byId.get(saved.id);
    if (!item) return;
    const list = saved.ids.flatMap((id) => byId.get(id) ?? []);
    resumeOnce = { id: item.id, at: saved.at };
    prime(item, list.length ? list : [item], saved.context);
  }, [items, activeId, prime]);

  useEffect(() => {
    const save = () => {
      const { activeId: id, playlist: list, context: ctx, media: el } = live.current;
      if (!id) return;
      const at = el()?.currentTime || (resumeOnce?.id === id ? resumeOnce.at : 0);
      writeLS(PLAY_KEY, JSON.stringify({ id, ids: list.map((i) => i.id), context: ctx, at } satisfies Saved));
    };
    const onHide = () => { if (document.visibilityState === "hidden") save(); };
    save();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", save);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", save);
    };
  }, [activeId, playlist, context]);
}
