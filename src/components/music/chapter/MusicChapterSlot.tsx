import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useMainAudioPlayback } from "@/playback/mainAudioPlaybackContext";
import { isAudioOnlyPath } from "@/mediaKind";
import {
  altTipCelebratedAt,
  isStarterDone,
  markStarterDone,
  setMusicChapter,
} from "@/lib/starterProgress";
import { exitTransition, motionDuration, pageTransition } from "@/lib/overlayMotion";
import type { MediaFile } from "@/types";
import { musicQueueSource, type MusicQueueSource } from "../musicQueueSource";
import { ChapterHeader } from "./ChapterParts";
import { ChapterTrail } from "./ChapterTrail";
import { MusicChapterStops } from "./MusicChapterStops";
import { chapterStops } from "./musicChapterLogic";
import { countLaunchMusicVisit, finishChapter, useChapterSession, useChapterVisible } from "./musicChapterSession";
import "./musicChapter.css";

/** After the Alt tip's celebration the panel waits this long, so the two moments do not land together. */
const AFTER_ALT_MS = 800;
const ALT_WINDOW_MS = 2000;
/** Long enough to read the First Listen badge before the card folds away. */
const FINISH_HOLD_MS = 2400;
/** The pen waits for the card's entrance and the marker to settle, so the trail starts from where the ring ends up. */
const TRAIL_AFTER_MS = 450;
/** Which step's number the trail starts from, by the index of the current step. */
const TRAIL_FROM: Record<number, string> = { 0: "chapter-find", 1: "chapter-listen" };

type Props = {
  tracks: MediaFile[];
  hasHistory: boolean;
  onPlayFile: (file: MediaFile, playlist?: MediaFile[], source?: MusicQueueSource | null) => void;
  className?: string;
};

/** Marks the first listen the moment audio plays in Music, then keeps the panel up for the flourish. */
function useFirstListen(active: boolean, reduce: boolean) {
  const playback = useMainAudioPlayback();
  const playingFile = useRuforgeStore((s) => s.playingFile);
  const finishing = useChapterSession((s) => s.finishing);
  const listening = !playback.paused && !!playingFile && isAudioOnlyPath(playingFile.path);

  useEffect(() => {
    if (!active || !listening || isStarterDone("music-listen")) return;
    useChapterSession.setState({ finishing: true });
    markStarterDone("music-listen");
  }, [active, listening]);

  useEffect(() => {
    if (!finishing) return;
    const t = window.setTimeout(finishChapter, reduce ? 1400 : FINISH_HOLD_MS);
    return () => window.clearTimeout(t);
  }, [finishing, reduce]);

  return finishing;
}

function Panel({ tracks, onPlayFile, finishing, reduce, className }: Omit<Props, "hasHistory"> & {
  finishing: boolean;
  reduce: boolean;
}) {
  const explored = useChapterSession((s) => s.explored);
  const setMusicView = useRuforgeStore((s) => s.setMusicView);
  const [startDelay] = useState(() =>
    !reduce && Date.now() - altTipCelebratedAt() < ALT_WINDOW_MS ? AFTER_ALT_MS : 0,
  );
  const stops = chapterStops({ trackCount: tracks.length, explored, listened: finishing });
  const now = stops.indexOf("current");
  // Finding and listening both happen in Explore, so both point the pen at its button; playing happens in the card.
  const trailFrom = finishing ? null : (TRAIL_FROM[now] ?? null);

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: reduce ? 0 : 12 }}
      animate={{ opacity: 1, y: 0, transition: { ...motionDuration(reduce, pageTransition), delay: startDelay / 1000 } }}
      exit={{ opacity: 0, y: reduce ? 0 : -8, transition: exitTransition(reduce, pageTransition) }}
    >
      <div
        className="rf-music-chapter overflow-hidden rounded-[20px]"
        style={{ background: "var(--music-surface-raised)" }}
        data-tip-anchor="chapter-card"
      >
        <ChapterHeader finishing={finishing} reduce={reduce} onSkip={() => setMusicChapter("dismissed")} />
        <div className="rf-chapter-rule mx-6" />
        <div className="px-3 pb-3 pt-3">
          <MusicChapterStops
            stops={stops}
            first={tracks[0]}
            onOpenExplore={() => setMusicView("explore")}
            onPlayFirst={() => onPlayFile(tracks[0], tracks, musicQueueSource("library", "Your library"))}
          />
        </div>
      </div>
      <ChapterTrail from={trailFrom} to="explore" card="chapter-card" delayMs={startDelay + TRAIL_AFTER_MS} reduce={reduce} />
    </motion.div>
  );
}

/** Music Home's first-run chapter: renders nothing once the first listen is done, dismissed or already history. */
export function MusicChapterSlot({ tracks, hasHistory, onPlayFile, className }: Props) {
  const reduce = !!useReducedMotion();
  const visible = useChapterVisible(hasHistory);
  const finishing = useFirstListen(visible, reduce);

  useEffect(countLaunchMusicVisit, []);
  useEffect(() => {
    useChapterSession.setState({ open: visible });
    return () => useChapterSession.setState({ open: false });
  }, [visible]);

  return (
    <AnimatePresence>
      {visible && (
        <Panel
          key="chapter"
          className={className}
          tracks={tracks}
          onPlayFile={onPlayFile}
          finishing={finishing}
          reduce={reduce}
        />
      )}
    </AnimatePresence>
  );
}
