import { motion, AnimatePresence } from "motion/react";
import { Icon } from "@iconify/react";
import { writeSubtitlePreferredLang } from "@/localVideoSubtitles";
import { Tooltip } from "./MiniPrimitives";
import type { useMiniSubtitles } from "./useMiniSubtitles";

export function MiniSubtitleButton({
  subs,
  isSmallMode,
  isMini,
}: {
  subs: ReturnType<typeof useMiniSubtitles>;
  isSmallMode: boolean;
  isMini: boolean;
}) {
  const {
    subtitleTracks,
    selectedSubtitleLang,
    setSelectedSubtitleLang,
    isSubtitlesEnabled,
    setIsSubtitlesEnabled,
    showSubtitleMenu,
    setShowSubtitleMenu,
  } = subs;

  return (
    <div className="relative flex items-center">
      <Tooltip text="Subtitles" disabled={isSmallMode}>
        <button
          onClick={() => {
            if (subtitleTracks.length > 1) {
              setShowSubtitleMenu(!showSubtitleMenu);
            } else {
              const only = subtitleTracks[0];
              if (isSubtitlesEnabled) {
                setIsSubtitlesEnabled(false);
              } else {
                setSelectedSubtitleLang(only.lang);
                setIsSubtitlesEnabled(true);
                writeSubtitlePreferredLang(only.lang);
              }
            }
          }}
          className={`transition-all p-1 rounded-lg active:scale-90 ${isSubtitlesEnabled ? 'text-[color:var(--accent)] bg-[color:var(--accent)]/10' : 'text-stone-400 hover:text-white'}`}
        >
          <Icon
            icon={isSubtitlesEnabled ? "streamline-ultimate:subtitles-bold" : "streamline-ultimate:subtitles"}
            width={isMini ? 16 : 20}
          />
        </button>
      </Tooltip>

      <AnimatePresence>
        {showSubtitleMenu && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="absolute bottom-full mb-3 right-0 bg-stone-950/95 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden shadow-2xl min-w-[120px] z-[110] p-1.5"
          >
            <button
              onClick={() => {
                setIsSubtitlesEnabled(false);
                setShowSubtitleMenu(false);
              }}
              className={`w-full px-3 py-1.5 text-left text-[9px] font-black tracking-widest transition-colors rounded-xl flex items-center justify-between ${!isSubtitlesEnabled ? "bg-[color:var(--accent)] text-[color:var(--rf-on-accent)]" : "text-stone-400 hover:bg-white/5 hover:text-white"}`}
            >
              <span>OFF</span>
              {!isSubtitlesEnabled && <Icon icon="tabler:check" width={10} />}
            </button>
            <div className="h-px bg-white/5 my-1 mx-2" />
            {subtitleTracks.map((track) => (
              <button
                key={track.lang + track.src}
                onClick={() => {
                  setSelectedSubtitleLang(track.lang);
                  setIsSubtitlesEnabled(true);
                  writeSubtitlePreferredLang(track.lang);
                  setShowSubtitleMenu(false);
                }}
                className={`w-full px-3 py-1.5 text-left text-[9px] font-black tracking-widest transition-colors rounded-xl flex items-center justify-between ${isSubtitlesEnabled && selectedSubtitleLang === track.lang ? "bg-[color:var(--accent)] text-[color:var(--rf-on-accent)]" : "text-stone-400 hover:bg-white/5 hover:text-white"}`}
              >
                <span className="truncate mr-2">{track.label.toUpperCase()}</span>
                {isSubtitlesEnabled && selectedSubtitleLang === track.lang && <Icon icon="tabler:check" width={10} />}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
