import { AnimatePresence, motion } from "motion/react";
import { ChevronLeft } from "lucide-react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { BuildIrisFill } from "@/components/navigation/BuildIrisFill";
import { closeLibraryPage } from "@/components/library/creatorPageStore";

interface StripTab {
  id: string;
  label: string;
  count?: number;
  active: boolean;
  pick: () => void;
}

interface GalleryTabStripProps {
  visible: boolean;
  gamesStrip: boolean;
  hasPageStrip: boolean;
  stripTabs: StripTab[];
  closeGamePage: () => void;
}

export function GalleryTabStrip({
  visible,
  gamesStrip,
  hasPageStrip,
  stripTabs,
  closeGamePage,
}: GalleryTabStripProps) {
  const galleryScrollChromeRaw = useRuforgeStore((s) => s.galleryScrollChrome);
  const galleryScrollChrome =
    typeof galleryScrollChromeRaw === "number" && Number.isFinite(galleryScrollChromeRaw)
      ? Math.min(1, Math.max(0, galleryScrollChromeRaw))
      : 0;
  const galleryScrollBulge = galleryScrollChrome > 0.08;

  return (
    <AnimatePresence mode="wait">
      {visible ? (
        <motion.div
          key={gamesStrip ? "game-tabs" : "gallery-tabs"}
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          className="absolute left-12 top-0 z-20 flex h-[var(--rf-tab-strip-h)] items-end pointer-events-none"
        >
          <div className="relative flex h-[var(--rf-tab-strip-h)] items-end pointer-events-auto">
            {galleryScrollChrome > 0 ? (
              <>
                <div
                  className="pointer-events-none absolute inset-0 bg-[color:var(--rf-bezel)] rounded-b-[28px]"
                  style={{
                    opacity: galleryScrollChrome,
                    clipPath: "inset(var(--rf-titlebar-h) -100px -100px -100px)",
                  }}
                  aria-hidden
                >
                  <BuildIrisFill />
                </div>
                <div
                  className="pointer-events-none absolute left-[-16px] top-[var(--rf-titlebar-h)] w-[16px] h-[16px] text-[color:var(--rf-bezel)]"
                  style={{ opacity: galleryScrollChrome }}
                  aria-hidden
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M16 0H0C8.83656 0 16 7.16344 16 16V0Z" fill="currentColor" /></svg>
                </div>
                <div
                  className="pointer-events-none absolute right-[-16px] top-[var(--rf-titlebar-h)] w-[16px] h-[16px] text-[color:var(--rf-bezel)]"
                  style={{ opacity: galleryScrollChrome }}
                  aria-hidden
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M0 0V16C0 7.16344 7.16344 0 16 0H0Z" fill="currentColor" /></svg>
                </div>
              </>
            ) : null}

            <div className="relative flex items-end pb-1 px-6">
              {gamesStrip || hasPageStrip ? (
                <button
                  type="button"
                  onClick={gamesStrip ? closeGamePage : closeLibraryPage}
                  aria-label={gamesStrip ? "Back to Games" : "Back to Library"}
                  className="relative z-10 flex h-[var(--rf-tab-strip-h)] items-end gap-1 pb-[7px] pl-1 pr-3 text-[13px] font-semibold text-stone-500 hover:text-stone-200 transition-colors pointer-events-auto"
                >
                  <ChevronLeft size={16} strokeWidth={2.75} className="mb-px" />
                  {gamesStrip ? "Games" : "Library"}
                </button>
              ) : null}
              <div className="flex items-end">
                {stripTabs.map(({ id: t, label, count, active: isActive, pick }) => {
                  return (
                    <button
                      key={t}
                      onClick={pick}
                      className="relative flex h-[var(--rf-tab-strip-h)] px-6 items-end pb-2 justify-center cursor-pointer pointer-events-auto group/tab"
                    >
                      {isActive && !galleryScrollBulge && (
                        <motion.div
                          layoutId="galleryTabShape"
                          className="absolute inset-0 bg-[color:var(--rf-bezel)] rounded-b-[24px] z-0"
                          style={{
                            clipPath:
                              "inset(var(--rf-titlebar-h) -100px -100px -100px)",
                          }}
                          transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                        >
                          <BuildIrisFill />
                          <div className="absolute left-[-16px] top-[var(--rf-titlebar-h)] w-[16px] h-[16px] text-[color:var(--rf-bezel)]">
                            <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M16 0H0C8.83656 0 16 7.16344 16 16V0Z" fill="currentColor" /></svg>
                          </div>
                          <div className="absolute right-[-16px] top-[var(--rf-titlebar-h)] w-[16px] h-[16px] text-[color:var(--rf-bezel)]">
                            <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M0 0V16C0 7.16344 7.16344 0 16 0H0Z" fill="currentColor" /></svg>
                          </div>
                        </motion.div>
                      )}
                      <span data-onboarding-target={t === "playlists" && !gamesStrip && !hasPageStrip ? "library-tab-playlists" : undefined} className={`font-black text-[10px] uppercase tracking-[0.2em] transition-colors relative z-10 ${isActive ? "text-[color:var(--accent)]" : "text-stone-500 group-hover/tab:text-stone-300"}`}>
                        {label}
                        {count ? <span className="ml-1.5 tabular-nums tracking-normal text-stone-600">{count}</span> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
