import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";

import { ActivityIslandWaveform } from "./ActivityIslandWaveform";
import type { DynamicIslandContent } from "./DynamicIsland";
import { ISLAND_SWAP_CONTENT } from "./islandLayout";
import {
  ISLAND_SKIP_TRANSITION,
  islandSkipCompactVariants,
  type IslandSkipDir,
} from "./islandSkipMotion";

function ContentShell({
  children,
  enterScale = 0.8,
  swap = false,
}: {
  children: ReactNode;
  enterScale?: number;
  /** Rides the shell squeeze when music and download trade places. */
  swap?: boolean;
}) {
  if (swap) {
    return (
      <motion.div {...ISLAND_SWAP_CONTENT} className="absolute inset-0">
        {children}
      </motion.div>
    );
  }
  return (
    <motion.div
      initial={{ opacity: 0, scale: enterScale }}
      animate={{ opacity: 1, scale: 1, transition: { duration: 0.2, delay: 0.1 } }}
      exit={{ opacity: 0, scale: enterScale, transition: { duration: 0.15 } }}
      className="absolute inset-0"
    >
      {children}
    </motion.div>
  );
}

/**
 * Pins a content layer to its own state's size, anchored top-center, so it never reflows while the
 * shell springs between sizes; the shell clips it instead. An exiting layer keeps the size it had,
 * since AnimatePresence renders it with its last props.
 */
export function IslandStage({ width, height, children }: { width: number; height: number; children: ReactNode }) {
  return (
    <div className="absolute left-1/2 top-0 -translate-x-1/2" style={{ width, height }}>
      {children}
    </div>
  );
}

export function IdleContent() {
  return (
    <ContentShell>
      <div className="pointer-events-none flex h-full items-center justify-center" />
    </ContentShell>
  );
}

function CompactCoverArt({
  src,
  trackKey,
  skipDir,
}: {
  src: string | null;
  trackKey: string;
  skipDir: IslandSkipDir;
}) {
  return (
    <div className="relative h-[22px] w-[22px] shrink-0 overflow-hidden rounded-[6px]">
      <AnimatePresence initial={false} custom={skipDir} mode="popLayout">
        <motion.div
          key={trackKey || "empty"}
          custom={skipDir}
          variants={islandSkipCompactVariants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={ISLAND_SKIP_TRANSITION}
          className="absolute inset-0 overflow-hidden rounded-[6px]"
        >
          {src ? (
            <img src={src} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="h-full w-full bg-white/10" />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

export function CompactContent({
  content,
  waveformLevels,
  skipDir,
}: {
  content: DynamicIslandContent;
  waveformLevels?: readonly number[];
  skipDir: IslandSkipDir;
}) {
  return (
    <ContentShell swap>
      <div className="pointer-events-none flex h-full items-center justify-between px-2.5">
        <CompactCoverArt
          src={content.coverSrc}
          trackKey={content.trackKey}
          skipDir={skipDir}
        />
        <ActivityIslandWaveform
          levels={waveformLevels}
          coverSrc={content.coverSrc}
          accentColor={content.accentColor}
          muted={content.isStub}
        />
      </div>
    </ContentShell>
  );
}
