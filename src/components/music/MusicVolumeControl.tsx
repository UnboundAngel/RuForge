import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { VolumeIcon } from "@/components/icons/blade/BladeControlIcons";
import { cn } from "@/lib/utils";
import { Slider } from "@/components/ui/Slider";

type Props = {
  volume: number;
  isMuted: boolean;
  onVolume: (v: number) => void;
  onMuted: (m: boolean) => void;
  /** Bumps when volume changes from outside this control (e.g. bar wheel). */
  interactTick?: number;
};

function volumeHintClass(pct: number) {
  if (pct < 10) return "text-[15px] font-semibold tracking-tight";
  if (pct < 100) return "text-[13px] font-semibold tracking-tight";
  return "text-[12px] font-semibold tracking-tight";
}

function clampPct(n: number) {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function MusicVolumeControl({
  volume,
  isMuted,
  onVolume,
  onMuted,
  interactTick = 0,
}: Props) {
  const isDraggingRef = useRef(false);
  const hideHintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isHovering, setIsHovering] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [hintPulse, setHintPulse] = useState(false);

  const displayPct = isMuted ? 0 : clampPct(volume * 100);
  const showHint = isHovering || isDragging || hintPulse;
  const iconActive = isHovering || isDragging || hintPulse;

  const clearHideHintTimer = useCallback(() => {
    if (hideHintTimer.current) {
      clearTimeout(hideHintTimer.current);
      hideHintTimer.current = null;
    }
  }, []);

  const scheduleHideHint = useCallback(() => {
    clearHideHintTimer();
    hideHintTimer.current = setTimeout(() => setHintPulse(false), 1400);
  }, [clearHideHintTimer]);

  const pulseHint = useCallback(() => {
    setHintPulse(true);
    scheduleHideHint();
  }, [scheduleHideHint]);

  useEffect(() => {
    if (interactTick <= 0) return;
    pulseHint();
  }, [interactTick, pulseHint]);

  useEffect(() => () => clearHideHintTimer(), [clearHideHintTimer]);

  const applyPct = useCallback((pct: number) => {
    const next = clampPct(pct);
    onVolume(next / 100);
    if (isMuted && next > 0) onMuted(false);
    pulseHint();
  }, [isMuted, onMuted, onVolume, pulseHint]);

  const onDragChange = useCallback((dragging: boolean) => {
    isDraggingRef.current = dragging;
    setIsDragging(dragging);
    if (dragging) pulseHint();
    else if (!isHovering) scheduleHideHint();
  }, [isHovering, pulseHint, scheduleHideHint]);

  return (
    <div
      className="relative flex items-center gap-2 min-w-0"
      onMouseEnter={() => {
        setIsHovering(true);
        clearHideHintTimer();
      }}
      onMouseLeave={() => {
        setIsHovering(false);
        if (!isDraggingRef.current) scheduleHideHint();
      }}
    >
      <div className="relative w-8 shrink-0" data-tip-anchor="volume">
        <AnimatePresence>
          {showHint && (
            <motion.div
              key="volume-hint"
              initial={{ opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 3 }}
              transition={{ duration: 0.12, ease: "easeOut" }}
              className="pointer-events-none absolute bottom-full left-0 right-0 z-10 mb-1 flex justify-center"
            >
              <span
                className={cn(
                  "inline-block w-[4ch] text-center tabular-nums leading-none",
                  volumeHintClass(displayPct),
                )}
                style={{ color: "var(--music-text-primary)" }}
              >
                {displayPct}%
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={() => onMuted(!isMuted)}
          className={cn(
            "flex h-8 w-8 items-center justify-center transition-opacity",
            iconActive ? "opacity-100" : "opacity-60 hover:opacity-100",
          )}
          style={{ color: "var(--music-text-primary)" }}
          aria-label={isMuted ? "Unmute" : "Mute"}
        >
          <VolumeIcon level={volume} muted={isMuted} />
        </button>
      </div>

      <Slider
        label="Volume"
        level={displayPct / 100}
        onChange={(v) => applyPct(v * 100)}
        onDragChange={onDragChange}
        thumbFill="var(--music-bg)"
        className="min-w-[72px] max-w-[96px] w-[88px] shrink-0"
      />
    </div>
  );
}
