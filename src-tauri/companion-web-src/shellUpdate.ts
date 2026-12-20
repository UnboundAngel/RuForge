import { useEffect } from "react";

const loaded = () => [...document.querySelectorAll("audio, video")].some((el) => !!(el as HTMLMediaElement).currentSrc);

// A reload drops the now-playing item and the mini player with it, so a paused track counts as busy
// too. Only a pull asks; a cold launch always gets the new build.
function reloadWhenIdle() {
  if (!loaded()) window.location.reload();
}

const ENTRY = /src="(\/assets\/[^"]+\.js)"/;

// A resumed Home Screen app never navigates, so the service worker never sees the new build; ask the PC directly.
export async function reloadIfNewBuild() {
  const current = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]');
  if (!current) return;
  try {
    const res = await fetch("/", { cache: "no-store" });
    if (!res.ok) return;
    const latest = ENTRY.exec(await res.text())?.[1];
    if (latest && new URL(current.src).pathname !== latest) reloadWhenIdle();
  } catch {
    // Offline: the cached shell is the best there is.
  }
}

// Home screen apps resume from a frozen state; RuForge may have restarted meanwhile. A resume never reloads:
// that rebuilt the whole page under the user's thumb, so a new build waits for a cold launch or a pull.
export function useOnResume(onResume: () => void) {
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") onResume();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [onResume]);
}
