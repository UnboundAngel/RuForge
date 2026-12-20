import { motion } from "motion/react";

export const Waveform = ({ isPaused, mutedBars }: { isPaused: boolean; mutedBars?: boolean }) => {
  const playingPaths1 = [
    "M12,1.5 C18,0.5 22.5,6 23.5,12 C24.5,18 19,23.5 12,23 C5,22.5 0.5,18.5 1.5,12 C2.5,5.5 6,2.5 12,1.5 Z",
    "M12,2.5 C16,1.5 20,4.5 22,9 C24,13.5 24,19 19,21.5 C14,24 8,24 4.5,20 C1,16 1.5,10.5 4,6 C6.5,1.5 8,3.5 12,2.5 Z",
    "M12,1 C17.5,2.5 21,5 21.5,11 C22,17 19.5,21.5 13,23 C6.5,24.5 2,21.5 1.5,15 C1,8.5 6.5,-0.5 12,1 Z"
  ];

  const playingPaths2 = [
    "M12,1 C6.5,-0.5 2,2.5 1.5,8 C1,13.5 5.5,18.5 12,19 C18.5,19.5 23,15.5 22.5,9 C22,2.5 17.5,2.5 12,1 Z",
    "M12,2 C8,1 3.5,4 2,8.5 C0.5,13 1,18.5 6,21 C11,23.5 17,23 20.5,19 C24,15 23,9.5 20.5,5 C18,0.5 16,3 12,2 Z",
    "M12,1.5 C6.5,0.5 2.5,6 1.5,12 C0.5,18 6,23.5 12,23 C18,22.5 22.5,18.5 21.5,12 C20.5,5.5 18,2.5 12,1.5 Z"
  ];

  const idlePaths1 = [
    "M12,2 C17,2 22,7 22,12 C22,17 17,22 12,22 C7,22 2,17 2,12 C2,7 7,2 12,2 Z",
    "M12,2.5 C16.5,2 21.5,7.5 21,12 C20.5,16.5 16.5,21.5 12,21.5 C7.5,21.5 2.5,16.5 3,12 C3.5,7.5 7.5,3 12,2.5 Z",
    "M12,2 C17,2 22,7 22,12 C22,17 17,22 12,22 C7,22 2,17 2,12 C2,7 7,2 12,2 Z"
  ];

  const fillClass = mutedBars ? "fill-white/60" : "fill-[color:var(--accent)]";

  return (
    <div className="relative flex items-center justify-center w-9 h-9 shrink-0">
      {/* Animated Ambient Glow */}
      <motion.div
        animate={{
          scale: isPaused ? [0.95, 1.05, 0.95] : [1, 1.3, 0.95, 1.2, 1],
          opacity: isPaused ? 0.2 : [0.3, 0.6, 0.4, 0.7, 0.3]
        }}
        transition={{
          duration: isPaused ? 3 : 1.5,
          repeat: Infinity,
          ease: "easeInOut"
        }}
        className="absolute inset-1.5 rounded-full bg-[color:var(--accent)] opacity-40 pointer-events-none"
        style={{ filter: "blur(8px)" }}
      />

      {/* Outer Morphing Fluid Layer (Semi-transparent, slower/counter-rotated) */}
      <svg viewBox="0 0 24 24" className={`absolute inset-1.5 w-6 h-6 ${fillClass} opacity-30`}>
        <motion.path
          key={isPaused ? 'paused' : 'playing'}
          animate={{
            d: isPaused ? idlePaths1 : playingPaths2,
            rotate: isPaused ? 0 : -360
          }}
          transition={{
            d: { duration: isPaused ? 4 : 2.2, repeat: Infinity, repeatType: "mirror", ease: "easeInOut" },
            rotate: { duration: 15, repeat: Infinity, ease: "linear" }
          }}
        />
      </svg>

      {/* Inner Morphing Fluid Layer (Prominent, faster) */}
      <svg viewBox="0 0 24 24" className={`relative w-[22px] h-[22px] ${fillClass} opacity-85 drop-shadow-md`}>
        <motion.path
          key={isPaused ? 'paused' : 'playing'}
          animate={{
            d: isPaused ? idlePaths1 : playingPaths1,
            rotate: isPaused ? 0 : 360
          }}
          transition={{
            d: { duration: isPaused ? 3 : 1.6, repeat: Infinity, repeatType: "mirror", ease: "easeInOut" },
            rotate: { duration: 12, repeat: Infinity, ease: "linear" }
          }}
        />
      </svg>
    </div>
  );
};
