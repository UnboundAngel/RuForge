import { useState, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";
import { Ban, Check, TriangleAlert } from "lucide-react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { jobHasDownloadTransferStarted } from "@/downloadQueue";
import {
  activeDownloadJobs,
  activeDownloadsLabel,
  averageDownloadPct,
  noneTransferStarted,
} from "@/lib/activeDownloadJobs";
import { cn } from "@/lib/utils";
import { CancelPopParticles } from "../CancelPopParticles";
import type { CollapsedCelebrate } from "../MusicExploreDownloadCollapsed";
import { OrbRing, PillProgressBorder, TrackThumb } from "./OrbParts";
import {
  cancelPopStyle,
  useOrbCancelSequence,
  useOrbCompleteSequence,
} from "./orbSequences";
import {
  CHIP_EXIT_MS,
  CHIP_SIZE,
  CHIP_THUMB,
  ORB_COMPLETE_FILL_MS,
  ORB_RING_OUTSET,
  SIDEBAR_MS,
  clampPct,
  resolveTrackThumb,
} from "./orbShared";

type DockChipProps = {
  celebrating?: CollapsedCelebrate | null;
  navCollapsed?: boolean;
  onClick: () => void;
};

/** Minimized download indicator shown in nav footer above Back button. */
export function ExploreDownloadDockChip({
  celebrating = null,
  navCollapsed = false,
  onClick,
}: DockChipProps) {
  // Read here, not passed down, so progress ticks re-render only the chip.
  const downloadJobs = useRuforgeStore((s) => s.downloadJobs);
  const activeJobs = downloadJobs.filter(
    (j) => j.status === "queued" || j.status === "downloading" || j.status === "paused",
  );
  const count = activeJobs.length;
  const activeJob =
    activeJobs.find((j) => j.status === "downloading") ??
    activeJobs.find((j) => j.status === "queued") ??
    activeJobs[0];

  const hasWork = count > 0 || !!celebrating;
  const [present, setPresent] = useState(hasWork);
  const [fadingOut, setFadingOut] = useState(false);
  const [livePct, setLivePct] = useState(0);
  const lastPctRef = useRef(0);

  const running = activeDownloadJobs(activeJobs);
  const multi = running.length > 1 && !celebrating;
  const avgPct = multi ? averageDownloadPct(running) : null;
  const title =
    celebrating?.title ??
    activeDownloadsLabel(multi ? running : [], () => "") ??
    activeJob?.metadata?.title ??
    "Downloading";
  const thumbnail = resolveTrackThumb(
    celebrating?.thumbnail ?? activeJob?.metadata?.thumbnail ?? null,
    celebrating?.url ?? activeJob?.url ?? "",
  );
  const warningVisual = celebrating?.kind === "complete" && !!celebrating.warning;
  const isCompleteTerminal = celebrating?.kind === "complete";
  const isCancelTerminal = celebrating?.kind === "cancel";
  const reducedMotion = useReducedMotion();
  const completeStartPct = isCompleteTerminal
    ? Math.min(clampPct(celebrating.startPct ?? lastPctRef.current), 99)
    : livePct;
  const cancelStartPct = isCancelTerminal
    ? Math.min(clampPct(celebrating.startPct ?? lastPctRef.current), 99)
    : livePct;
  const completeSeq = useOrbCompleteSequence(isCompleteTerminal, completeStartPct);
  const cancelSeq = useOrbCancelSequence(isCancelTerminal, cancelStartPct);
  const displayPct = isCompleteTerminal
    ? completeSeq.ringPct
    : isCancelTerminal
      ? cancelSeq.ringPct
      : livePct;
  const ringSuccess = isCompleteTerminal && !warningVisual;
  const ringWarning = isCompleteTerminal && warningVisual;
  const ringCancel = isCancelTerminal;
  const showCompleteIcon = isCompleteTerminal;
  const pillProgressClassName = isCompleteTerminal
    ? "rf-orb-complete-stroke"
    : isCancelTerminal
      ? "rf-orb-cancel-stroke"
      : "rf-dock-chip-progress-stroke";
  const cancelPopTargetStyle = isCancelTerminal
    ? cancelPopStyle(cancelSeq.popping, cancelSeq.popScale, cancelSeq.popOpacity, reducedMotion)
    : undefined;

  useLayoutEffect(() => {
    if (hasWork) {
      setPresent(true);
      setFadingOut(false);
      return;
    }
    if (!present) return;
    setFadingOut(true);
    const t = window.setTimeout(() => {
      setPresent(false);
      setFadingOut(false);
      setLivePct(0);
      lastPctRef.current = 0;
    }, CHIP_EXIT_MS);
    return () => window.clearTimeout(t);
  }, [hasWork, present, celebrating]);

  useEffect(() => {
    if (celebrating) return;
    if (!activeJob) return;
    const pct =
      avgPct != null
        ? Math.min(clampPct(avgPct), 99)
        : activeJob.status === "downloading"
          ? Math.min(clampPct(activeJob.progress?.percentage ?? 0), 99)
          : clampPct(activeJob.progress?.percentage ?? 0);
    lastPctRef.current = pct;
    setLivePct(pct);
  }, [celebrating, activeJob, avgPct]);

  const indeterminate =
    (isCancelTerminal && !!celebrating?.holdIndeterminate) ||
    (!celebrating &&
      !!activeJob &&
      livePct < 100 &&
      (multi
        ? noneTransferStarted(running)
        : activeJob.status === "queued" ||
          activeJob.status === "paused" ||
          (activeJob.status === "downloading" &&
            !jobHasDownloadTransferStarted(activeJob))));
  const ringIndeterminate = indeterminate && !isCompleteTerminal && !isCancelTerminal;

  const removeDownloadJob = useRuforgeStore((s) => s.removeDownloadJob);

  const handleCancelAll = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      for (const job of activeJobs) {
        void removeDownloadJob(job.id, { manual: true });
      }
    },
    [activeJobs, removeDownloadJob],
  );

  if (!present) return null;

  const showCancel = count > 0;

  const ariaLabel = showCompleteIcon
    ? warningVisual
      ? "Download timed out. Click to expand."
      : "Download complete. Click to expand."
    : isCancelTerminal
      ? "Download cancelled. Click to expand."
      : `${count} download${count !== 1 ? "s" : ""} in progress. Click to expand.`;

  return (
    <div
      className={cn(
        "group/dock-chip relative flex items-center min-w-0",
        navCollapsed ? "justify-center w-full" : "w-full gap-1",
        fadingOut ? "opacity-0 scale-[0.96]" : "opacity-100 scale-100",
        "transition-[opacity,transform] ease-out",
      )}
      style={{ transitionDuration: `${SIDEBAR_MS}ms` }}
    >
      <div className={cn("relative min-w-0", navCollapsed ? "shrink-0" : "flex flex-1 min-w-0")}>
        <button
          type="button"
          onClick={onClick}
          className={cn(
            "rf-dock-chip rf-music-tooltip-anchor relative flex min-w-0 items-center rounded-full",
            navCollapsed
              ? "overflow-visible justify-center gap-0 px-0 w-11"
              : cn(
                  "w-full gap-2 pl-1 pr-2.5",
                  isCancelTerminal ? "overflow-visible" : "overflow-hidden",
                ),
            "transition-[width,padding,gap,opacity] ease-out hover:opacity-90",
          )}
          style={{
            height: navCollapsed ? CHIP_SIZE + ORB_RING_OUTSET * 2 : CHIP_SIZE,
            minWidth: navCollapsed ? CHIP_SIZE + ORB_RING_OUTSET * 2 : CHIP_SIZE,
            transitionDuration: `${SIDEBAR_MS}ms`,
            background: "var(--music-surface-raised)",
            color: "var(--music-text-primary)",
            ...cancelPopTargetStyle,
          }}
          aria-label={ariaLabel}
          data-tooltip={navCollapsed ? "Expand downloads" : undefined}
        >
      <div
        className={cn(
          "pointer-events-none absolute inset-0",
          !isCancelTerminal && "transition-opacity ease-out",
          !isCancelTerminal && (navCollapsed ? "opacity-0" : "opacity-100"),
        )}
        style={!isCancelTerminal ? { transitionDuration: `${SIDEBAR_MS}ms` } : undefined}
        aria-hidden={navCollapsed}
      >
        <PillProgressBorder
          pct={displayPct}
          indeterminate={ringIndeterminate}
          success={ringSuccess}
          warning={ringWarning}
          cancel={ringCancel}
          progressClassName={pillProgressClassName}
        />
      </div>

      <div
        className={cn(
          "relative shrink-0 flex items-center justify-center overflow-visible transition-[width,height] ease-out",
        )}
        style={{
          width: navCollapsed ? CHIP_SIZE + ORB_RING_OUTSET * 2 : CHIP_THUMB,
          height: navCollapsed ? CHIP_SIZE + ORB_RING_OUTSET * 2 : CHIP_THUMB,
          transitionDuration: `${SIDEBAR_MS}ms`,
        }}
      >
        <div
          className="relative"
          style={{
            width: navCollapsed ? CHIP_SIZE : CHIP_THUMB,
            height: navCollapsed ? CHIP_SIZE : CHIP_THUMB,
          }}
        >
          <TrackThumb
            thumbnail={thumbnail}
            title={title}
            size={navCollapsed ? CHIP_SIZE : CHIP_THUMB}
          />

          <div
            className={cn(
              "pointer-events-none absolute inset-0 transition-opacity ease-out",
              navCollapsed ? "opacity-100" : "opacity-0",
            )}
            style={{ transitionDuration: `${SIDEBAR_MS}ms` }}
            aria-hidden={!navCollapsed}
          >
            <OrbRing
              pct={displayPct}
              indeterminate={ringIndeterminate}
              success={ringSuccess}
              warning={ringWarning}
              cancel={ringCancel}
              orbSize={CHIP_SIZE}
              progressClassName={pillProgressClassName}
            />
          </div>

          {showCompleteIcon && (
            <div
              className="absolute inset-0 z-[1] flex items-center justify-center rounded-full pointer-events-none"
              style={{
                background: "rgb(0 0 0 / 0.5)",
                opacity: completeSeq.iconOpacity,
                transform: `scale(${completeSeq.iconScale})`,
                transition: `
                  transform ${ORB_COMPLETE_FILL_MS}ms cubic-bezier(0.16, 1, 0.3, 1),
                  opacity ${ORB_COMPLETE_FILL_MS}ms ease-out
                `,
              }}
            >
              {warningVisual ? (
                <TriangleAlert
                  size={navCollapsed ? 14 : 12}
                  strokeWidth={2.5}
                  style={{ color: "#eab308" }}
                />
              ) : (
                <Check
                  size={navCollapsed ? 14 : 12}
                  strokeWidth={2.5}
                  style={{ color: "#22c55e" }}
                />
              )}
            </div>
          )}

          {navCollapsed && !showCompleteIcon && count > 1 && (
            <span
              className="absolute inset-0 z-[1] flex items-center justify-center rounded-full pointer-events-none"
              style={{ background: "rgb(0 0 0 / 0.42)" }}
            >
              <span
                className="text-[10px] font-bold tabular-nums leading-none select-none"
                style={{ color: "#fff", textShadow: "0 1px 3px rgb(0 0 0 / 0.9)" }}
              >
                {count > 99 ? "99+" : count}
              </span>
            </span>
          )}
        </div>
      </div>

      <span
        className={cn(
          "relative z-[1] truncate text-left text-[11px] font-medium leading-none whitespace-nowrap overflow-hidden",
          "transition-[max-width,opacity,flex] ease-out",
          navCollapsed ? "max-w-0 opacity-0 flex-[0_0_0px]" : "max-w-full opacity-100 flex-1 min-w-0 pr-0.5",
        )}
        style={{ transitionDuration: `${SIDEBAR_MS}ms` }}
        aria-hidden={navCollapsed}
      >
        {title}
      </span>
      <CancelPopParticles active={isCancelTerminal && cancelSeq.popped} />
        </button>
        {showCancel && navCollapsed && (
          <button
            type="button"
            onClick={handleCancelAll}
            className="rf-music-tooltip-anchor absolute -top-0.5 -right-0.5 z-[2] flex h-5 w-5 shrink-0 items-center justify-center rounded-full opacity-0 transition-opacity group-hover/dock-chip:opacity-100"
            style={{
              color: "var(--music-accent)",
              background: "var(--music-surface-raised)",
            }}
            aria-label="Stop all downloads"
            data-tooltip="Stop all"
          >
            <Ban size={10} />
          </button>
        )}
      </div>
      {showCancel && !navCollapsed && (
        <button
          type="button"
          onClick={handleCancelAll}
          className="rf-music-tooltip-anchor z-[2] flex h-6 w-6 shrink-0 items-center justify-center rounded opacity-50 transition-opacity hover:opacity-100"
          style={{ color: "var(--music-text-secondary)" }}
          aria-label="Stop all downloads"
          data-tooltip="Stop all"
        >
          <Ban size={12} />
        </button>
      )}
    </div>
  );
}
