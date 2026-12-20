import { useEffect, useState } from "react";
import { animate, motion, PresenceContext, useReducedMotion } from "motion/react";
import { FakeCursor } from "../ui/FakeCursor";
import releaseLogo from "@/assets/brand/ruforge-logo.svg";
import { OVERLAY_EASE, overlayPanelTransition } from "@/lib/overlayMotion";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useAppVersion, useInvoked, type SystemCenterInfo } from "../system-center/systemCenterData";
import { useSystemCenterStore } from "../system-center/systemCenterStore";
import type { StageProps } from "./areas";
import "./systemCenterStage.css";

// The logo lands like a sticker slapped on: the one spring on this dialog, because the logo is the feature's door.
// It waits for the dialog's panel rise to land, so the spring is not hidden under the fade.
const LOGO_DELAY = overlayPanelTransition.duration;
const LOGO_SPRING = { type: "spring", stiffness: 260, damping: 18, delay: LOGO_DELAY } as const;
const CLIMB_FLOOR = 0.6;
const PRESS_AT = 0.95;
const LOGO_TILT = -8;

/** Hands the poster logo to System Center so it flies into the panel from where it sits. */
function openFromLogo(card: HTMLElement) {
  const img = card.querySelector<HTMLImageElement>("[data-wn-sc-logo]");
  if (!img) {
    useSystemCenterStore.getState().show();
    return;
  }
  const box = img.getBoundingClientRect();
  // The box of a tilted square is wider than the square, so the size comes from the layout and only the middle from the box.
  const size = img.offsetWidth;
  const rect = new DOMRect(box.left + box.width / 2 - size / 2, box.top + box.height / 2 - size / 2, size, size);
  img.style.visibility = "hidden";
  useSystemCenterStore.getState().show("home", { rect, rotate: LOGO_TILT, src: releaseLogo });
}

/** 0 to 1 on the logo's clock, so the user's own numbers land with it. */
function useClimbProgress(): number {
  const reduce = useReducedMotion();
  const [progress, setProgress] = useState(reduce ? 1 : 0);
  useEffect(() => {
    if (reduce) {
      setProgress(1);
      return;
    }
    const controls = animate(0, 1, { duration: 1.1, delay: LOGO_DELAY, ease: OVERLAY_EASE, onUpdate: setProgress });
    return () => controls.stop();
  }, [reduce]);
  return progress;
}

/** Starts from a floor, never 0, so the first visible frame already shows a real-looking number. */
function climb(target: number, progress: number): number {
  return Math.round(target * (CLIMB_FLOOR + (1 - CLIMB_FLOOR) * progress));
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <span className="flex flex-col">
      <span className="font-display text-[26px] font-extrabold leading-none tracking-[-0.03em] tabular-nums text-white">{value}</span>
      <span className="mt-1.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-white/50">{label}</span>
    </span>
  );
}

/** The user's own logo, poster sized, pressed by the cursor that opens System Center from it. */
function GiantLogo() {
  const reduce = useReducedMotion();
  return (
    // PageSwap's AnimatePresence has initial={false}, which would skip every `initial` below; this stage is its own entrance.
    <PresenceContext.Provider value={null}>
    <span className="pointer-events-none absolute right-12 top-1/2 size-[164px] -translate-y-1/2" aria-hidden>
      <motion.span
        className="rf-wn-sc-logo absolute inset-0"
        initial={reduce ? false : { opacity: 0, rotate: -30, scale: 0.6 }}
        animate={{ opacity: 1, rotate: LOGO_TILT, scale: 1 }}
        transition={reduce ? { duration: 0 } : LOGO_SPRING}
      >
        {!reduce && (
          <motion.span
            className="rf-wn-sc-ring absolute inset-0 rounded-[42px]"
            initial={{ opacity: 0, scale: 1 }}
            animate={{ opacity: [0, 0.9, 0], scale: [1, 1, 1.35] }}
            transition={{ duration: 0.9, delay: PRESS_AT, times: [0, 0.1, 1], ease: OVERLAY_EASE }}
          />
        )}
        <motion.img
          src={releaseLogo}
          data-wn-sc-logo
          alt=""
          draggable={false}
          className="relative size-full object-cover"
          initial={false}
          animate={reduce ? undefined : { scale: [1, 0.93, 1] }}
          transition={{ duration: 0.34, delay: PRESS_AT }}
        />
      </motion.span>
      <motion.span
        className="absolute -bottom-3 -right-2"
        initial={reduce ? false : { opacity: 0, x: 40, y: 40 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        transition={reduce ? { duration: 0 } : { duration: 0.5, delay: 0.45, ease: OVERLAY_EASE }}
      >
        <motion.span
          className="block"
          initial={false}
          animate={reduce ? undefined : { scale: [1, 0.82, 1] }}
          transition={{ duration: 0.3, delay: PRESS_AT }}
        >
          <FakeCursor height={44} />
        </motion.span>
      </motion.span>
    </span>
    </PresenceContext.Provider>
  );
}

/** System Center's stage: a poster for this install, the user's logo as the door and their own numbers as the headline. */
export function SystemCenterStage({ tile, onGo }: StageProps) {
  const version = useAppVersion();
  const info = useInvoked<SystemCenterInfo>("system_center_info");
  const libraryCount = useRuforgeStore((s) => s.entries.length);
  const progress = useClimbProgress();

  return (
    <button
      type="button"
      data-tooltip="Open My RuForge"
      onClick={(e) => {
        const card = e.currentTarget;
        onGo(() => openFromLogo(card));
      }}
      className="rf-wn-sc group relative flex min-h-[188px] w-full overflow-hidden rounded-[20px] px-6 py-5 text-left transition-transform duration-200 focus-visible:outline-none active:scale-[0.99]"
    >
      <GiantLogo />
      <span className="relative flex max-w-[58%] flex-col">
        <span className="font-display text-[40px] font-extrabold leading-[0.95] tracking-[-0.035em] text-white">{tile.label}</span>
        <span className="mt-3 max-w-[34ch] text-[13px] leading-relaxed text-white/70">{tile.text}</span>
        <span className="mt-5 flex gap-8">
          <Stat value={info ? climb(info.launches, progress).toLocaleString() : "-"} label="Launches" />
          <Stat value={climb(libraryCount, progress).toLocaleString()} label="In your library" />
          <Stat value={version ? `v${version}` : "-"} label="Installed" />
        </span>
      </span>
    </button>
  );
}
