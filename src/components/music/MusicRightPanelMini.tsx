import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { QueueIcon, RecentIcon, RightPanelIcon } from "@/components/icons/blade/BladeNextIcons";
import { cn } from "@/lib/utils";
import { MUSIC_MENU_SURFACE } from "./musicMenuTokens";
import type { RightPanelTab } from "./MusicRightPanel";
import { StateToggleButton } from "@/components/ui/StateToggleButton";
import { PANEL_TOGGLE } from "./right-panel/panelToggle";
import { Music2 } from "@/components/icons/blade/icons";
import { BladeIcon } from "@/components/icons/blade/BladeIcon";

/**
 * Clears the custom scrollbar thumb (right 3px + 5px wide) and, with the 1px border and 52px
 * pill, centers Expand 40px in and 20px down: where Minimize sits in the open panel.
 */
const MINI_PANEL_RIGHT_INSET = "13px";
const MINI_PANEL_TOP = "3px";
const MINI_HINT_MS = 2200;
/** Full-height edge band: wide enough to hit easily, stops before most content. */
const HOVER_ARM_RIGHT = "8px";
const HOVER_ARM_WIDTH = "40px";
const ZONE_HIT_PAD = 16;

type MiniProps = {
  activeTab: RightPanelTab;
  onTabChange: (t: RightPanelTab) => void;
  showSegmentsTab: boolean;
  /** Show Now Playing reopen when a track is playing and the rail is minimized. */
  showNowPlaying: boolean;
  hintKey: number;
};

type TabDef = { id: RightPanelTab; label: string; icon: (selected: boolean) => ReactNode };

const NOW_PLAYING_TAB: TabDef = {
  id: "nowPlaying",
  label: "Now Playing",
  icon: () => <Music2 size={19} aria-hidden />,
};

const QUEUE_TAB: TabDef = {
  id: "queue",
  label: "Queue",
  icon: () => <QueueIcon size={19} />,
};

const HISTORY_TAB: TabDef = {
  id: "history",
  label: "Recent",
  icon: (selected) => <RecentIcon selected={selected} size={19} />,
};

const SEGMENTS_TAB: TabDef = {
  id: "segments",
  label: "Segments",
  icon: () => <BladeIcon name="section" size={19} aria-hidden />,
};

function tabItemsFor(showSegmentsTab: boolean, showNowPlaying: boolean): TabDef[] {
  const utility = showSegmentsTab ? [QUEUE_TAB, HISTORY_TAB, SEGMENTS_TAB] : [QUEUE_TAB, HISTORY_TAB];
  return showNowPlaying ? [NOW_PLAYING_TAB, ...utility] : utility;
}

/** Hover popup on the main column edge; no layout width when minimized. Dressed like the Music menus. */
export function MusicRightPanelMini({
  activeTab,
  onTabChange,
  showSegmentsTab,
  showNowPlaying,
  hintKey,
}: MiniProps) {
  const [hovered, setHovered] = useState(false);
  const [hintVisible, setHintVisible] = useState(false);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const armRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);

  const clearHintTimer = useCallback(() => {
    if (hintTimerRef.current !== null) {
      clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
  }, []);

  const pointerInsideZone = useCallback((clientX: number, clientY: number, withPill: boolean) => {
    const rects = (withPill ? [pillRef.current, armRef.current, dockRef.current] : [armRef.current, dockRef.current])
      .filter((el): el is HTMLDivElement => el != null)
      .map((el) => el.getBoundingClientRect());
    return rects.some((r) =>
      clientX >= r.left - ZONE_HIT_PAD
      && clientX <= r.right + ZONE_HIT_PAD
      && clientY >= r.top - ZONE_HIT_PAD
      && clientY <= r.bottom + ZONE_HIT_PAD,
    );
  }, []);

  useEffect(() => {
    if (hintKey <= 0) return;
    clearHintTimer();
    setHintVisible(true);
    hintTimerRef.current = setTimeout(() => {
      setHintVisible(false);
      hintTimerRef.current = null;
    }, MINI_HINT_MS);
    return clearHintTimer;
  }, [hintKey, clearHintTimer]);

  // The arm and dock zones are click-through so content under them (shelf edge arrows, the
  // last card in a row) stays usable; the pointer position alone decides the hover.
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const overShelfArrow = (e.target as Element | null)?.closest?.(".rf-shelf-arrow") != null;
      setHovered((was) => !overShelfArrow && pointerInsideZone(e.clientX, e.clientY, was));
    };
    window.addEventListener("pointermove", onPointerMove);
    return () => window.removeEventListener("pointermove", onPointerMove);
  }, [pointerInsideZone]);

  const showPill = hovered || hintVisible;
  const tabItems = tabItemsFor(showSegmentsTab, showNowPlaying);
  const expandTab =
    activeTab === "nowPlaying" && !showNowPlaying
      ? "queue"
      : activeTab;

  return (
    <div
      className="rf-music-right-panel-mini pointer-events-none absolute inset-y-0 right-0 z-[45]"
      aria-hidden={!showPill}
    >
      <div
        ref={armRef}
        className="absolute top-2 bottom-2"
        style={{ right: HOVER_ARM_RIGHT, width: HOVER_ARM_WIDTH }}
        aria-hidden
      />

      <div
        ref={dockRef}
        className="absolute top-2"
        style={{
          right: MINI_PANEL_RIGHT_INSET,
          width: "var(--music-sidebar-collapsed-width)",
          height: "min(16rem, calc(100% - 1rem))",
        }}
        aria-hidden
      />

      <div
        className="pointer-events-none absolute flex flex-col items-end"
        style={{ top: MINI_PANEL_TOP, right: MINI_PANEL_RIGHT_INSET }}
      >
        <motion.div
          ref={pillRef}
          className={cn("flex flex-col overflow-hidden rounded-[12px] border shadow-2xl", MUSIC_MENU_SURFACE)}
          initial={false}
          animate={{
            opacity: showPill ? 1 : 0,
            x: showPill ? 0 : 10,
          }}
          transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
          onPointerEnter={() => setHovered(true)}
          style={{ pointerEvents: showPill ? "auto" : "none" }}
        >
          <div className="flex justify-center shrink-0 pb-1.5">
            <StateToggleButton
              label="Expand panel"
              onClick={() => onTabChange(expandTab)}
              size="sm"
              className={PANEL_TOGGLE}
            >
              <RightPanelIcon open={false} size={16} />
            </StateToggleButton>
          </div>

          <div className="mx-auto h-px w-1/2 shrink-0 bg-white/[0.1]" aria-hidden />

          <div className="flex flex-col gap-0.5 py-2 px-1.5 items-center pb-2.5">
            {tabItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  data-active={active ? "true" : "false"}
                  className="rf-music-nav-item rf-music-tooltip-anchor relative flex items-center justify-center w-10 h-10 p-0 text-sm font-medium"
                  data-tooltip={item.label}
                >
                  <span data-nav-icon className="inline-flex w-5 h-5 items-center justify-center shrink-0">
                    {item.icon(active)}
                  </span>
                </button>
              );
            })}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
