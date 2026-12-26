import { motion, AnimatePresence } from "motion/react";
import { BladeIcon } from "@/components/icons/blade/BladeIcon";
import { VolumeIcon } from "@/components/icons/blade/BladeControlIcons";
import { PlayPauseMorphIcon } from "@/components/ui/PlayPauseMorphIcon";

export type PlayerCenterFeedbackState =
  | { kind: "play" }
  | { kind: "pause" }
  | { kind: "volume"; level: number; muted: boolean }
  | { kind: "cc"; enabled: boolean }
  | { kind: "cc-unavailable" };

const ICON_SIZE = 28;
const COMPACT_ICON_SIZE = 16;

function FeedbackVolumeIcon({ level, muted, compact = false }: { level: number; muted: boolean; compact?: boolean }) {
  return (
    <VolumeIcon
      level={level}
      muted={muted}
      size={compact ? COMPACT_ICON_SIZE : ICON_SIZE}
      className={muted ? "text-red-500" : "text-white"}
    />
  );
}

function CcIcon({ enabled, unavailable }: { enabled?: boolean; unavailable?: boolean }) {
  const colorClass = unavailable
    ? "text-white"
    : enabled
      ? "text-white"
      : "text-white/55";

  return (
    <span className={`relative inline-flex ${colorClass}`}>
      <BladeIcon name="captions" size={ICON_SIZE} />
      {unavailable && (
        <span
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
          aria-hidden
        >
          <span className="block h-[2px] w-[130%] -rotate-45 rounded-full bg-red-500" />
        </span>
      )}
    </span>
  );
}

function feedbackKey(feedback: PlayerCenterFeedbackState): string {
  switch (feedback.kind) {
    case "volume":
      return `volume-${feedback.muted}-${Math.round(feedback.level * 100)}`;
    case "cc":
      return `cc-${feedback.enabled}`;
    default:
      return feedback.kind;
  }
}

export function PlayerCenterFeedback({
  feedback,
  compact = false,
}: {
  feedback: PlayerCenterFeedbackState | null;
  /** Strip-height windows: one small pill with icon and value side by side. */
  compact?: boolean;
}) {
  if (compact) {
    return (
      <AnimatePresence>
        {feedback && (
          <motion.div
            key={feedbackKey(feedback)}
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="absolute inset-0 z-[100] flex items-center justify-center pointer-events-none"
          >
            <div className="flex h-7 items-center gap-1.5 rounded-full bg-black/70 px-2.5">
              {(feedback.kind === "play" || feedback.kind === "pause") && (
                <PlayPauseMorphIcon playing={feedback.kind === "pause"} size={COMPACT_ICON_SIZE} className="text-white" />
              )}
              {feedback.kind === "volume" && (
                <>
                  <FeedbackVolumeIcon level={feedback.level} muted={feedback.muted} compact />
                  <span className="text-[12px] font-semibold tabular-nums text-white">
                    {feedback.muted ? 0 : Math.round(feedback.level * 100)}%
                  </span>
                </>
              )}
              {feedback.kind === "cc" && (
                <span className="text-[11px] font-semibold text-white">
                  Captions {feedback.enabled ? "on" : "off"}
                </span>
              )}
              {feedback.kind === "cc-unavailable" && (
                <span className="text-[11px] font-semibold text-white/90">No captions</span>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    );
  }

  return (
    <AnimatePresence>
      {feedback && (
        <motion.div
          key={feedbackKey(feedback)}
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.92 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="absolute inset-0 z-[100] flex items-center justify-center pointer-events-none"
        >
          <div className="flex flex-col items-center gap-2">
            {feedback.kind === "volume" && (
              <span className="rounded-full bg-black/60 px-2.5 py-0.5 text-[17px] font-medium tabular-nums text-white">
                {feedback.muted ? 0 : Math.round(feedback.level * 100)}%
              </span>
            )}
            {feedback.kind === "cc-unavailable" && (
              <span className="rounded-full bg-black/60 px-2.5 py-0.5 text-[13px] font-medium text-white/90">
                None
              </span>
            )}
            <div className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-black/60">
              {(feedback.kind === "play" || feedback.kind === "pause") && (
                <PlayPauseMorphIcon
                  playing={feedback.kind === "pause"}
                  size={ICON_SIZE}
                  className={feedback.kind === "play" ? "ml-0.5 text-white" : "text-white"}
                />
              )}
              {feedback.kind === "volume" && (
                <FeedbackVolumeIcon level={feedback.level} muted={feedback.muted} />
              )}
              {feedback.kind === "cc" && <CcIcon enabled={feedback.enabled} />}
              {feedback.kind === "cc-unavailable" && <CcIcon unavailable />}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
