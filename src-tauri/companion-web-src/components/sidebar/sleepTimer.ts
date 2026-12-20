import { useEffect, useRef, useState } from "react";

type Sleep = { kind: "off" } | { kind: "minutes"; endsAt: number } | { kind: "track" };

export type SleepChoice = "off" | "track" | number;

export const SLEEP_MINUTES = [15, 30, 45, 60] as const;

/** Pauses whatever plays here after a set time or at the end of the current track; lives as long as the app. */
export function useSleepTimer(media: () => HTMLMediaElement | null) {
  const [sleep, setSleep] = useState<Sleep>({ kind: "off" });
  const [now, setNow] = useState(() => Date.now());
  const mediaRef = useRef(media);
  mediaRef.current = media;

  useEffect(() => {
    if (sleep.kind !== "minutes") return;
    // The label only shows whole minutes, so refresh it rarely; the pause itself is one timeout.
    const label = window.setInterval(() => setNow(Date.now()), 15_000);
    const stop = window.setTimeout(() => {
      mediaRef.current()?.pause();
      setSleep({ kind: "off" });
    }, Math.max(0, sleep.endsAt - Date.now()));
    return () => {
      window.clearInterval(label);
      window.clearTimeout(stop);
    };
  }, [sleep]);

  // Autoplay starts the next item on `ended`, so stop a beat before the end instead.
  useEffect(() => {
    if (sleep.kind !== "track") return;
    const check = () => {
      const el = mediaRef.current();
      if (!el || !Number.isFinite(el.duration) || el.duration - el.currentTime > 0.6) return;
      el.pause();
      setSleep({ kind: "off" });
    };
    document.addEventListener("timeupdate", check, true);
    return () => document.removeEventListener("timeupdate", check, true);
  }, [sleep]);

  const label =
    sleep.kind === "off" ? "Off" : sleep.kind === "track" ? "End of track" : `${Math.max(1, Math.ceil((sleep.endsAt - now) / 60_000))} min left`;
  const set = (choice: SleepChoice) => {
    const t = Date.now();
    setNow(t);
    setSleep(choice === "off" ? { kind: "off" } : choice === "track" ? { kind: "track" } : { kind: "minutes", endsAt: t + choice * 60_000 });
  };
  const picked: SleepChoice | null = sleep.kind === "off" ? "off" : sleep.kind === "track" ? "track" : null;
  return { on: sleep.kind !== "off", label, set, picked };
}

export type SleepTimer = ReturnType<typeof useSleepTimer>;
