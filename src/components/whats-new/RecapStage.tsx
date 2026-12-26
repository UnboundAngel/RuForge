import { useEffect, useState } from "react";
import { motion, PresenceContext, useReducedMotion } from "motion/react";
import { localImageSrc } from "@/lib/localImageSrc";
import { OVERLAY_EASE, overlayPanelTransition } from "@/lib/overlayMotion";
import { inkContrast } from "@/prominentColor";
import { FallbackImg } from "../ui/FallbackImg";
import { OPEN_NOTE_EVENT } from "@/notifications/types";
import type { StageProps } from "./areas";
import { useArtSongs, useArtWall } from "./tileArtMedia";
import { MOCK_SONGS } from "./tileArtMock";
import "./recapStage.css";

/** Left, top, size and turn of each print in the pile, back to front. */
const PILE = [
  { left: 178, top: -34, size: 124, turn: 12 },
  { left: 8, top: -14, size: 112, turn: -9 },
  { left: 186, top: 104, size: 128, turn: -7 },
  { left: 18, top: 112, size: 112, turn: 8 },
  { left: 84, top: 28, size: 148, turn: -4 },
];

/** By event, not import: the recap is scheduled code and owns this note id. */
export function openRecapShow(): void {
  window.dispatchEvent(new CustomEvent(OPEN_NOTE_EVENT, { detail: "stats:year-2026" }));
}

/** The user's newest covers and thumbnails that still read in one ink, strongest first. Null while they are being checked. */
function useLegiblePrints(): string[] | null {
  const songs = useArtSongs();
  const wall = useArtWall();
  const [prints, setPrints] = useState<string[] | null>(null);
  useEffect(() => {
    let live = true;
    const score = async (chain: string[]) => {
      for (const path of chain) {
        const contrast = await inkContrast(localImageSrc(path));
        if (contrast > 0) return { path, contrast };
      }
      return null;
    };
    void Promise.all([...songs.map((s) => s.covers), ...wall].map(score)).then((rows) => {
      const legible = rows.filter((r) => r !== null).sort((a, b) => b.contrast - a.contrast);
      if (live) setPrints([...new Set(legible.map((r) => r.path))]);
    });
    return () => {
      live = false;
    };
  }, [songs, wall]);
  return prints;
}

/** Printed in ink on paper and thrown down one by one. */
function PrintPile() {
  const reduce = useReducedMotion();
  const own = useLegiblePrints();
  if (!own) return null;
  const mocks = MOCK_SONGS.map((s) => s.covers[0]);
  const prints = [...own, ...mocks, mocks[0]].slice(0, PILE.length);
  return (
    // PageSwap's AnimatePresence has initial={false}, which would skip the entrance below.
    <PresenceContext.Provider value={null}>
      <span className="pointer-events-none absolute inset-y-0 right-3 w-[312px]" aria-hidden>
        {PILE.map(({ left, top, size, turn }, i) => {
          // The strongest picture lands last, on top.
          const n = PILE.length - 1 - i;
          return (
            <motion.span
              key={i}
              className="rf-wn-recap-print absolute"
              style={{ left, top, width: size, height: size }}
              initial={reduce ? false : { opacity: 0, scale: 1.35, rotate: turn * 2.5 }}
              animate={{ opacity: 1, scale: 1, rotate: turn }}
              transition={
                reduce
                  ? { duration: 0 }
                  : { duration: 0.44, delay: overlayPanelTransition.duration + i * 0.09, ease: OVERLAY_EASE }
              }
            >
              <FallbackImg
                src={prints[n]}
                local={n < own.length}
                className="size-full object-cover"
                fallback={<img src={mocks[n % mocks.length]} alt="" draggable={false} className="size-full object-cover" />}
              />
            </motion.span>
          );
        })}
      </span>
    </PresenceContext.Provider>
  );
}

/** Recap's stage: a gig poster in the recap's own red, ink and paper. */
export function RecapStage({ tile, onGo }: StageProps) {
  return (
    <button
      type="button"
      data-tooltip="Play your recap"
      onClick={() => onGo(openRecapShow)}
      className="rf-wn-recap relative flex min-h-[216px] w-full items-end overflow-hidden rounded-[20px] px-6 py-5 text-left transition-transform duration-200 focus-visible:outline-none active:scale-[0.99]"
    >
      <PrintPile />
      <span className="relative flex max-w-[50%] flex-col">
        <span className="rf-wn-recap-title font-display text-[76px] font-extrabold leading-[0.85] tracking-[-0.05em]">
          {tile.label}
        </span>
        <span className="mt-4 max-w-[34ch] text-[13px] font-medium leading-relaxed">{tile.text}</span>
      </span>
    </button>
  );
}
