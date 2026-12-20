import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import collage from "@/assets/welcome/collage.webp";
import { launchStarFlight } from "@/components/tips/starFlightStore";
import { useAppLogo } from "@/lib/appLogo";
import { exitTransition, motionDuration, overlayFadeTransition, overlaySettleTransition } from "@/lib/overlayMotion";
import { OVERLAY_Z_CLASS } from "@/lib/overlayZIndex";
import { isStarterDone, useStarterProgress } from "@/lib/starterProgress";
import { FirstDownloadQuest } from "./FirstDownloadQuest";
import { useInkPen } from "./useInkPen";
import { useStalled } from "./useStalled";
import { useWelcomeDownload } from "./useWelcomeDownload";
import { useWelcomeFlow, type WelcomeProgress } from "./useWelcomeFlow";
import { useWelcomeSetup } from "./useWelcomeSetup";
import { useDemoDownload } from "./welcomeDemoDownload";
import { welcomeCarry } from "./welcomeCarry";
import { questLayout } from "./welcomeLayout";
import { collapseToCorner, openRoute, updateToolsFromWelcome } from "./welcomeLeave";
import { WelcomeDemoBar } from "./WelcomeDemoBar";
import { WelcomeFirstOneIn, type WelcomeRoute } from "./WelcomeFirstOneIn";
import { WelcomeInk } from "./WelcomeInk";
import { Quest, ToolsQuest, type QuestState } from "./WelcomeQuests";
import { QUEST_LEFT, QUEST_TOP, STOPS } from "./welcomeInkPaths";
import { closeWelcome, useWelcomeStore } from "./welcomeStore";
import "./welcome.css";

const STOP_NAMES = ["Tools", "First download", "Your ink"];
/** Never drawn bigger than this, so a 4k window does not get billboard text. */
const MAX_SCALE = 1.2;
/** The tools download is called slow when it has not moved for this long. */
const SLOW_NOTICE_MS = 20_000;

const fitScale = () => Math.min(MAX_SCALE, window.innerWidth / 1280, window.innerHeight / 800);

function useStageScale(): number {
  const [scale, setScale] = useState(fitScale);
  useEffect(() => {
    const onResize = () => setScale(fitScale());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return scale;
}

function questState(i: number, p: WelcomeProgress): QuestState {
  if (i < p.step) return "gone";
  return i === p.step && p.open ? "on" : "waiting";
}

/** A stop passed with Later or Skip keeps its number instead of a check, so the map never claims it was done. */
function stopState(i: number, p: WelcomeProgress, skipped: readonly boolean[]): string | undefined {
  if (i < p.step) return skipped[i] ? "skipped" : "done";
  return i === p.step && p.open ? "on" : undefined;
}

function Stops({ progress, states }: { progress: WelcomeProgress; states: (string | undefined)[] }) {
  return STOPS.map(([x, y], i) => (
    <div
      key={STOP_NAMES[i]}
      className="rf-welcome-stop"
      style={{ left: x, top: y, "--rf-welcome-delay": `${500 + i * 140}ms` } as CSSProperties}
      data-seen={progress.mapShown || undefined}
      data-state={states[i]}
      data-beside={i === 0 || undefined}
    >
      <div className="rf-welcome-dot">
        <b>{i + 1}</b>
        <svg className="rf-welcome-check" viewBox="0 0 16 16" aria-hidden>
          <path d="M3 8.5l3.2 3.2L13 4.8" />
        </svg>
      </div>
      <div className="rf-welcome-name">{STOP_NAMES[i]}</div>
    </div>
  ));
}

function WelcomeStage() {
  const logo = useAppLogo(26);
  const reduce = useReducedMotion() ?? false;
  const scale = useStageScale();
  const pen = useInkPen(reduce);
  const demo = useWelcomeStore((s) => s.demo);
  const replay = useWelcomeStore((s) => s.replay);
  const demoTools = useWelcomeStore((s) => s.demoTools);
  const demoVideo = useWelcomeStore((s) => s.demoVideo);
  const [startStop] = useState(() => (demo || replay ? 0 : (useStarterProgress.getState().welcomeStop ?? 0)));
  const { tools, codec, downloadMb, download } = useWelcomeSetup(demo, demoTools);
  const realDl = useWelcomeDownload();
  const demoDl = useDemoDownload(demoVideo, tools.kind === "ready");
  const dl = demo ? demoDl : realDl;
  const flow = useWelcomeFlow({
    pen,
    tools,
    codec,
    dl,
    demo,
    replay,
    reduce,
    startStop,
    demoOffline: demo && demoTools === "offline",
  });
  const { progress, fastForward } = flow;
  const stalled = useStalled(
    tools.kind === "working",
    tools.kind === "working" ? `${tools.stage}:${tools.percent}:${tools.name}` : "",
    SLOW_NOTICE_MS,
  );
  const { carry, busy } = welcomeCarry(progress.step, tools, codec, dl);
  const layout = questLayout(scale);

  // Escape skips the setup; anything else during the opening finishes the writing at once.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (!e.defaultPrevented) closeWelcome();
        return;
      }
      fastForward();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", fastForward, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", fastForward, true);
    };
  }, [fastForward]);

  // A resumed welcome lost the job it tracked, but the starter record still knows the download landed.
  const downloaded = dl.phase === "done" || (startStop === 2 && isStarterDone("first-download"));
  // Tools still downloading behind Keep going are not skipped; the leg is still growing toward them.
  const skipped = [tools.kind !== "ready" && tools.kind !== "working", !downloaded, false];
  const states = STOPS.map((_, i) => stopState(i, progress, skipped));

  // The star is drawn over the download's own frame while the welcome is still up, then rides out as it
  // closes. A skipped download has no frame and nothing earned the ask, so it waits for another day.
  const leaveVia = (route: WelcomeRoute) => {
    if (downloaded) launchStarFlight(demo, document.querySelector(".rf-welcome-first-item .rf-welcome-thumb"));
    flow.leave(route, () => {
      closeWelcome();
      if (!demo) openRoute(route, dl.filePath);
    });
  };

  return (
    <>
      <img className="rf-welcome-wall" src={collage} alt="" draggable={false} />
      <div className="rf-welcome-veil" />
      <header className="rf-welcome-head" data-tauri-drag-region="deep">
        <div className="rf-welcome-brand">
          <img src={logo} alt="" draggable={false} />
          RuForge
        </div>
        <div className="rf-welcome-caps" aria-hidden>
          {STOPS.map((_, i) => (
            <i key={STOP_NAMES[i]} data-state={states[i]} />
          ))}
        </div>
        {demo ? <WelcomeDemoBar /> : null}
        <div className="rf-welcome-skip-slot">
          <button type="button" className="rf-welcome-skip" onClick={closeWelcome}>
            Skip setup
          </button>
          <div className="w-px h-4 bg-stone-500/20 mx-1" />
        </div>
      </header>
      <div className="rf-welcome-stage" style={{ width: 1280 * scale, height: 800 * scale, "--rf-s": scale } as CSSProperties}>
        <div className="rf-welcome-layer" style={{ zoom: scale }}>
          <div className="rf-welcome-shade" style={{ left: 180, top: -10, width: 960, height: 380 }} />
          <div className="rf-welcome-shade" style={{ left: 40, top: 330, width: 1200, height: 260 }} />
          {/* One shade per quest, fixed behind it: switching quests fades one out and the next in, nothing travels. */}
          {QUEST_LEFT.map((left, i) => (
            <div
              key={STOP_NAMES[i]}
              className="rf-welcome-shade rf-welcome-shade--quest"
              style={{ left: left - 130, top: QUEST_TOP - 110 }}
              data-on={questState(i, progress) === "on" || undefined}
            />
          ))}
        </div>
        <WelcomeInk pen={pen} mapShown={progress.mapShown} carry={carry} busy={busy} />
        <div className="rf-welcome-layer" style={{ zoom: scale }}>
          <Stops progress={progress} states={states} />
        </div>
        <div
          className="rf-welcome-layer rf-welcome-layer--quests"
          data-compact={layout.compact || undefined}
          style={
            {
              zoom: layout.zoom,
              "--rf-ql-0": `${layout.lefts[0]}px`,
              "--rf-ql-1": `${layout.lefts[1]}px`,
              "--rf-ql-2": `${layout.lefts[2]}px`,
              "--rf-qt": `${layout.top}px`,
            } as CSSProperties
          }
        >
          <ToolsQuest
            state={questState(0, progress)}
            tools={tools}
            codec={codec}
            downloadMb={downloadMb}
            wantCodec={flow.wantCodec}
            failures={flow.failures}
            offline={flow.offline}
            stalled={stalled}
            onWantCodec={flow.setWantCodec}
            onDownload={download}
            onNext={flow.nextTools}
            onKeepGoing={flow.keepGoing}
            onLater={flow.laterTools}
          />
          <Quest index={1} state={questState(1, progress)}>
            <FirstDownloadQuest
              dl={dl}
              toolsReady={tools.kind === "ready"}
              onBrowse={() => collapseToCorner(true)}
              onSkip={flow.skipDownload}
              onSlow={() => collapseToCorner(false)}
              onUpdateTools={() => void updateToolsFromWelcome()}
            />
          </Quest>
          <WelcomeFirstOneIn
            state={questState(2, progress)}
            dl={dl}
            downloaded={downloaded}
            route={flow.route}
            onRoute={leaveVia}
          />
        </div>
      </div>
    </>
  );
}

/**
 * First launch: a pen writes "welcome" and keeps going, drawing the path through three stops
 * (the tools, a first download, your ink) instead of a cold confirm popup.
 */
export function WelcomeScreen({ blocked }: { blocked: boolean }) {
  const covering = useWelcomeStore((s) => s.covering);
  const reduce = useReducedMotion();
  return createPortal(
    <AnimatePresence>
      {covering && !blocked ? (
        <motion.div
          key="welcome"
          role="dialog"
          aria-modal="true"
          aria-label="Welcome to RuForge"
          className={`rf-welcome ${OVERLAY_Z_CLASS.welcome}`}
          data-reduce={reduce || undefined}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: motionDuration(reduce, overlayFadeTransition) }}
          // The welcome lifts away and the app is already underneath.
          exit={{ y: "-100%", transition: exitTransition(reduce, overlaySettleTransition) }}
        >
          <WelcomeStage />
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
