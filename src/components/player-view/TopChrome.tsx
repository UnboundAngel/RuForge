import { motion, AnimatePresence, type MotionValue } from "motion/react";
import { ArrowLeft } from "@/components/icons/blade/icons";

export function TopChrome({
  show,
  sidePanelInset,
  onBack,
  name,
  chapterTitle,
  audioOnly,
  playbackSpeed,
}: {
  show: boolean;
  sidePanelInset: MotionValue<number>;
  onBack: () => void;
  name: string;
  /** Active chapter title, or the SponsorBlock chapter label when there is none. */
  chapterTitle: string | null | undefined;
  audioOnly: boolean;
  playbackSpeed: number;
}) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          transition={{ duration: 0.2 }}
          style={{ right: sidePanelInset }}
          className="absolute top-0 left-0 px-8 pt-6 pb-20 flex items-start justify-between z-[70] bg-gradient-to-b from-black/85 via-black/30 to-transparent pointer-events-none"
        >
          <div className="flex items-center gap-5 pointer-events-auto">
            <button
              onClick={onBack}
              className="w-11 h-11 flex items-center justify-center text-stone-400 hover:text-white transition-all active:scale-90"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
            <div>
              <h2 className="text-lg font-black tracking-tight text-white leading-tight truncate max-w-xl">
                {name.replace(/_/g, " ")}
              </h2>
              {chapterTitle && (
                <p className="text-sm text-stone-400 truncate max-w-xl mt-0.5">
                  {chapterTitle}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                {audioOnly && (
                  <span className="text-[10px] font-black tracking-widest text-sky-400 uppercase px-2 py-0.5 bg-sky-400/10 border border-sky-400/20 rounded-md">
                    AUDIO
                  </span>
                )}
                {playbackSpeed !== 1 && (
                  <span className="text-[10px] font-black tracking-widest text-sky-400 uppercase px-2 py-0.5 bg-sky-400/10 border border-sky-400/20 rounded-md">
                    {playbackSpeed}×
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 pointer-events-auto">
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
