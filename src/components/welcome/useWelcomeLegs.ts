import { useCallback, useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { installCodecPack } from "@/lib/codecPackFlow";
import type { InkPen } from "./useInkPen";
import type { WelcomeDownload } from "./useWelcomeDownload";
import { legProgress, type SetupRowState } from "./welcomeSetupState";

/** step: stops finished so far (0 to 3). open: the stop at `step` is up; false while the pen travels. */
export type WelcomeProgress = { step: number; open: boolean; mapShown: boolean };

type LegsInput = {
  pen: InkPen;
  progress: WelcomeProgress;
  setProgress: Dispatch<SetStateAction<WelcomeProgress>>;
  tools: SetupRowState;
  codec: SetupRowState | null;
  wantCodec: boolean;
  demo: boolean;
  dl: WelcomeDownload;
  /** True once the user moved on while the tools leg is still growing behind them. */
  growing: MutableRefObject<boolean>;
  advance: (from: number, writeLeg: boolean) => Promise<void>;
  pause: (ms: number) => Promise<boolean>;
  demoOffline: boolean;
  onFailure: (offline: boolean) => void;
};

/**
 * The downloads are the pen: stop 1's leg grows with the tools (and the codec pack after them on linux),
 * stop 2's leg grows with the first video. Ink is never taken back, so each leg keeps its peak.
 */
export function useWelcomeLegs(input: LegsInput) {
  const { pen, progress, setProgress, tools, codec, wantCodec, demo, dl, growing, advance, pause } = input;
  const sawInstall = useRef(false);
  const codecStarted = useRef(false);
  const toolsPeak = useRef(0);
  const videoPeak = useRef(0);
  const videoDone = useRef(false);
  const legOneInked = useRef(false);

  const onTools = progress.step === 0 && progress.open;
  const codecFollows = wantCodec && !demo && codec != null;
  const toolsFailed = tools.kind === "error";
  const toolsReady = tools.kind === "ready";
  const codecKind = codec?.kind;

  /** Starts the linux codec pack once; a real password prompt never runs in the replay (`codecFollows` is false there). */
  const startCodec = useCallback(() => {
    if (codecStarted.current) return;
    codecStarted.current = true;
    void installCodecPack();
  }, []);

  // A failure counts once; if the user already moved on, the tools stop comes back so the retry is on screen.
  const { demoOffline, onFailure } = input;
  useEffect(() => {
    if (!toolsFailed) return;
    sawInstall.current = true;
    toolsPeak.current = 0;
    onFailure(demoOffline || !navigator.onLine);
    if (!growing.current) return;
    growing.current = false;
    setProgress((p) => ({ ...p, step: 0, open: true }));
  }, [toolsFailed, demoOffline, onFailure, growing, setProgress]);

  useEffect(() => {
    if (toolsReady && codecFollows && codecKind === "idle" && sawInstall.current) startCodec();
  }, [toolsReady, codecFollows, codecKind, startCodec]);

  const legOn = onTools || growing.current;
  const toolsWorking = tools.kind === "working";
  const codecWorking = codecKind === "working";
  const fraction = legProgress(tools, codec, codecFollows);
  useEffect(() => {
    if (!legOn) return;
    const working = toolsWorking || codecWorking;
    if (working) sawInstall.current = true;
    const codecPending = codecFollows && (codecWorking || (codecKind === "idle" && !codecStarted.current));
    if (toolsReady && sawInstall.current && !codecPending) {
      sawInstall.current = false;
      toolsPeak.current = 1;
      pen.hold(1, 1);
      growing.current = false;
      if (onTools) {
        void pause(600).then((ok) => {
          if (ok) void advance(0, false);
        });
      }
      return;
    }
    if (!working) return;
    toolsPeak.current = Math.max(toolsPeak.current, fraction);
    pen.hold(1, toolsPeak.current);
  }, [legOn, onTools, toolsReady, toolsWorking, codecWorking, codecKind, codecFollows, fraction, pen, advance, pause, growing]);

  const onVideo = progress.step === 1 && progress.open;
  useEffect(() => {
    if (!onVideo) return;
    if (dl.phase === "downloading") {
      if (!legOneInked.current) {
        legOneInked.current = true;
        pen.set(1, 1);
      }
      videoPeak.current = Math.max(videoPeak.current, dl.percent / 100);
      pen.hold(2, videoPeak.current);
      return;
    }
    if (dl.phase !== "done" || videoDone.current) return;
    videoDone.current = true;
    pen.set(1, 1);
    pen.hold(2, 1);
    void pause(600).then((ok) => {
      if (ok) void advance(1, false);
    });
  }, [onVideo, dl.phase, dl.percent, pen, advance, pause]);

  return { startCodec };
}
