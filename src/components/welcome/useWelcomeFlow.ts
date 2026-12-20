import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { markStarterDone, noteWelcomeRanThisSession, setWelcomeStop } from "@/lib/starterProgress";
import type { InkPen } from "./useInkPen";
import { useWelcomeLegs, type WelcomeProgress } from "./useWelcomeLegs";
import type { WelcomeDownload } from "./useWelcomeDownload";
import type { SetupRowState } from "./welcomeSetupState";
import type { WelcomeRoute } from "./WelcomeFirstOneIn";

export type { WelcomeProgress };

const WORD_MS = 1800;
const INTRO_LEG_MS = 900;
const LEG_MS = 1100;
const UNDERLINE_MS = 600;
const FAREWELL_MS = 500;

type FlowInput = {
  pen: InkPen;
  tools: SetupRowState;
  codec: SetupRowState | null;
  dl: WelcomeDownload;
  demo: boolean;
  replay: boolean;
  reduce: boolean;
  /** Where a quit welcome resumes; 0 starts with the writing. */
  startStop: number;
  demoOffline: boolean;
};

/**
 * The welcome's script: the pen writes the word and the underline to stop 1 (any click or key finishes it at
 * once), then the downloads write the legs at their real progress, and the last stop underlines the way out.
 */
export function useWelcomeFlow(input: FlowInput) {
  const { pen, tools, codec, dl, demo, replay } = input;
  const [progress, setProgress] = useState<WelcomeProgress>({ step: 0, open: false, mapShown: false });
  const [wantCodec, setWantCodec] = useState(false);
  const [failures, setFailures] = useState(0);
  const [offline, setOffline] = useState(false);
  const [route, setRoute] = useState<WelcomeRoute | null>(null);
  const alive = useRef(true);
  const latest = useRef(input);
  latest.current = input;
  const growing = useRef(false);
  const introDone = useRef(false);
  const fast = useRef(false);
  const leaving = useRef(false);
  const startStop = useRef(input.startStop);

  /** Resolves after `ms` (none when motion is reduced) with whether the welcome is still up. */
  const pause = useCallback(
    (ms: number) =>
      new Promise<boolean>((done) => window.setTimeout(() => done(alive.current), latest.current.reduce ? 0 : ms)),
    [],
  );

  /** Closes stop `from`, writes the leg to the next stop, then opens it. */
  const advance = useCallback(
    async (from: number, writeLeg: boolean) => {
      setProgress((p) => ({ ...p, step: from + 1, open: false }));
      if (writeLeg && !(await pen.write(from === 0 ? 1 : 2, LEG_MS))) return;
      if (alive.current) setProgress((p) => ({ ...p, open: true }));
    },
    [pen],
  );

  const onFailure = useCallback((isOffline: boolean) => {
    setFailures((n) => n + 1);
    setOffline(isOffline);
  }, []);

  const { startCodec } = useWelcomeLegs({
    pen,
    progress,
    setProgress,
    tools,
    codec,
    wantCodec,
    demo,
    dl,
    growing,
    advance,
    pause,
    demoOffline: input.demoOffline,
    onFailure,
  });

  useLayoutEffect(() => {
    alive.current = true;
    pen.reset();
    const openFirstStop = () => {
      const { tools: t, codec: c, replay: isReplay } = latest.current;
      // Nothing to get (or a replay, which never reinstalls): stop 1 is already done, the pen goes straight on.
      if (isReplay || (t.kind === "ready" && !(c != null && c.kind !== "ready"))) void advance(0, true);
      else setProgress((p) => ({ ...p, open: true }));
    };
    const settle = () => {
      introDone.current = true;
      pen.set("word", 1);
      pen.set(0, 1);
      setProgress((p) => ({ ...p, mapShown: true }));
      openFirstStop();
    };
    const resume = (stop: number) => {
      introDone.current = true;
      pen.set("word", 1);
      for (let i = 0; i <= stop && i <= 2; i++) pen.set(i as 0 | 1 | 2, 1);
      setProgress({ step: stop, open: true, mapShown: true });
    };
    const intro = async () => {
      if (!(await pen.write("word", WORD_MS))) return fast.current ? settle() : undefined;
      setProgress((p) => ({ ...p, mapShown: true }));
      if (!(await pen.write(0, INTRO_LEG_MS))) return fast.current ? settle() : undefined;
      settle();
    };
    if (startStop.current > 0 && !latest.current.replay) resume(Math.min(2, startStop.current));
    else void intro();
    return () => {
      alive.current = false;
    };
  }, [pen, advance]);

  /** A click or key during the opening finishes the writing and shows the finished map. */
  const fastForward = useCallback(() => {
    if (introDone.current || fast.current) return;
    fast.current = true;
    pen.stop();
  }, [pen]);

  useEffect(() => {
    if (!demo) noteWelcomeRanThisSession();
  }, [demo]);

  useEffect(() => {
    if (!demo && tools.kind === "ready") markStarterDone("tools");
  }, [demo, tools.kind]);

  useEffect(() => {
    if (!demo && !replay && progress.open) setWelcomeStop(progress.step);
  }, [demo, replay, progress.open, progress.step]);

  /** Tools stop, Later or Skip for now: only this stop is skipped, the welcome goes on. */
  const laterTools = useCallback(() => {
    growing.current = false;
    void advance(0, true);
  }, [advance]);

  /** First download stop, Skip: only this stop is skipped, the pen writes on to the ink. */
  const skipDownload = useCallback(() => void advance(1, true), [advance]);

  /** Moves on while the tools keep downloading; the leg to stop 2 keeps growing behind the next stop. */
  const keepGoing = useCallback(() => {
    growing.current = true;
    void advance(0, false);
  }, [advance]);

  const nextTools = useCallback(() => {
    const { codec: c, demo: isDemo } = latest.current;
    if (wantCodec && !isDemo && c != null && c.kind !== "ready") {
      // The pack installs on the leg, so its progress is seen where the user is looking.
      growing.current = true;
      startCodec();
      void advance(0, false);
      return;
    }
    void advance(0, true);
  }, [advance, wantCodec, startCodec]);

  /** The last stop: the route taken is underlined, the stop checks off, then the welcome hands over. */
  const leave = useCallback(
    (taken: WelcomeRoute, then: () => void) => {
      if (leaving.current) return;
      leaving.current = true;
      setRoute(taken);
      void (async () => {
        if (!(await pause(UNDERLINE_MS))) return;
        setProgress((p) => ({ ...p, step: 3, open: false }));
        if (await pause(FAREWELL_MS)) then();
      })();
    },
    [pause],
  );

  return { progress, wantCodec, setWantCodec, failures, offline, route, nextTools, keepGoing, laterTools, skipDownload, leave, fastForward };
}
