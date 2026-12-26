import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ListEnd, ListStart, Play } from "@/components/icons/blade/icons";
import { overlayFadeTransition, overlayPanelTransition } from "@/lib/overlayMotion";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { cn } from "@/lib/utils";
import { MUSIC_DROP_ATTR, useMusicDragPayload, useMusicDropZone } from "./add-songs/musicPointerDrag";
import { useMusicLibraryTracks } from "./useMusicPlaylists";
import { addToQueue, allQueued, dragFiles, playNext, playNow } from "./musicQueueDrops";
import type { MediaFile } from "@/types";

function DropCard({
  icon,
  title,
  label,
  onFiles,
}: {
  icon: ReactNode;
  title: string;
  label?: (files: MediaFile[]) => string | undefined;
  onFiles: (files: MediaFile[]) => void;
}) {
  const library = useMusicLibraryTracks();
  const [over, setOver] = useState(false);
  const id = useMusicDropZone({
    accepts: (p) => dragFiles(p, library).length > 0,
    drop: (p) => onFiles(dragFiles(p, library)),
    setOver,
    label: (p) => label?.(dragFiles(p, library)) ?? title,
  });
  return (
    <motion.div
      {...{ [MUSIC_DROP_ATTR]: id }}
      animate={{ scale: over ? 1.02 : 1 }}
      transition={overlayPanelTransition}
      className={cn(
        "flex flex-1 flex-col items-center justify-center gap-2 rounded-xl transition-colors duration-150",
        over ? "bg-white/[0.16] text-white" : "bg-white/[0.06] text-white/70",
      )}
    >
      {icon}
      <span className="text-sm font-bold">{title}</span>
    </motion.div>
  );
}

/**
 * Covers the right panel while songs are dragged: the top half plays them next, the bottom half
 * adds them to the end of the queue. With nothing playing, one card plays them right away.
 */
export function MusicQueueDrop() {
  const payload = useMusicDragPayload();
  const playing = useRuforgeStore((s) => s.playingFile != null);
  return (
    <AnimatePresence>
      {payload && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={overlayFadeTransition}
          className="absolute inset-0 z-30 flex flex-col gap-2 p-3 bg-[var(--music-surface)]/90 backdrop-blur-sm"
        >
          {playing ? (
            <>
              <DropCard icon={<ListStart size={28} />} title="Play next" onFiles={playNext} />
              <DropCard
                icon={<ListEnd size={28} />}
                title="Add to queue"
                label={(files) => (allQueued(files) ? "Already in your queue" : undefined)}
                onFiles={addToQueue}
              />
            </>
          ) : (
            <DropCard icon={<Play size={28} />} title="Play now" onFiles={playNow} />
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
