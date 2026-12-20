import { useSyncExternalStore } from "react";
import { hasSeen, markSeen } from "./settings";
import type { CompanionItem } from "./types";

export type IntroId = "save" | "install" | "offline" | "storage";
export type Intro = { id: IntroId; item?: CompanionItem };

let current: Intro | null = null;
const listeners = new Set<() => void>();

function set(next: Intro | null) {
  current = next;
  listeners.forEach((fn) => fn());
}

/** Opens the intro for an event the first time it happens; false when already seen or another is up. */
export function requestIntro(id: IntroId, item?: CompanionItem): boolean {
  if (current || hasSeen(id)) return false;
  set({ id, item });
  return true;
}

let installTimer = 0;

/** In a browser tab, pitches the home screen app once the first seconds of playback are past. It never covers the
 * open player (a sheet over a playing video or the now-playing screen); it waits for the player to close. */
export function scheduleInstallIntro(): void {
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia("(display-mode: standalone)").matches;
  if (standalone || installTimer || hasSeen("install")) return;
  const attempt = () => {
    if (document.querySelector('.ph-player:not([aria-hidden="true"])')) {
      installTimer = window.setTimeout(attempt, 3000);
      return;
    }
    installTimer = 0;
    requestIntro("install");
  };
  installTimer = window.setTimeout(attempt, 8000);
}

/** Opens a sheet on request, even one already seen (the strip and storage links). */
export function openIntro(id: IntroId): void {
  if (!current) set({ id });
}

export function closeIntro() {
  if (!current) return;
  markSeen(current.id);
  set(null);
}

export function useIntro(): Intro | null {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => current,
  );
}
