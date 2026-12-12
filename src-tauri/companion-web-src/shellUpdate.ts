import { useEffect } from "react";

const playing =() => [...document.querySelectorAll("audio, video")].some((el) => !(el as HTMLMediaElement).paused);

// Never cut off a song: wait for the next pause before swapping the app out.
export function reloadWhenIdle() {
  const reload = () => window.location.reload();
  if (!playing()) {
    reload();
    return;
  }
  document.addEventListener("pause", () => { if (!playing()) reload(); }, { capture: true });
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

// Home screen apps resume from a frozen state; RuForge may have restarted or rebuilt meanwhile.
export function useOnResume(onResume: () => void) {
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      onResume();
      void reloadIfNewBuild();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [onResume]);
}
