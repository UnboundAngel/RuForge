import { useEffect, useRef, useState } from "react";
import { motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { MarqueeText } from "@/components/downloader/DownloadJobQueuePanel";
import type { IslandSkipDir } from "@/components/island/islandSkipMotion";

type Meta = { title: string; artist: string; album: string | null };

type Props = Meta & {
  trackKey: string;
  skipDir: IslandSkipDir;
};

/**
 * One persistent block that fades its text out and back in on a track change. A keyed
 * AnimatePresence here left exits that never finished stacked in flow above the live
 * block, which walked old titles up to the top of the stage.
 */
export function ExpandedTrackMeta({ trackKey, title, artist, album, skipDir }: Props) {
  const reduceMotion = useReducedMotion();
  const controls = useAnimationControls();
  const [shown, setShown] = useState<Meta>({ title, artist, album });
  const metaRef = useRef<Meta>({ title, artist, album });
  metaRef.current = { title, artist, album };
  const keyRef = useRef(trackKey);
  const swappingRef = useRef(false);
  const skipDirRef = useRef(skipDir);
  skipDirRef.current = skipDir;

  useEffect(() => {
    if (trackKey === keyRef.current) return;
    keyRef.current = trackKey;
    const dir = reduceMotion ? 0 : skipDirRef.current;
    let cancelled = false;
    swappingRef.current = true;

    void (async () => {
      await controls.start({
        opacity: 0,
        y: dir * -6,
        transition: { duration: reduceMotion ? 0.12 : 0.14, ease: "easeOut" },
      });
      if (cancelled) return;
      setShown(metaRef.current);
      controls.set({ y: dir * 8 });
      await controls.start({
        opacity: 1,
        y: 0,
        transition: { duration: reduceMotion ? 0.15 : 0.22, ease: "easeOut" },
      });
      if (cancelled) return;
      swappingRef.current = false;
    })();

    return () => {
      cancelled = true;
      swappingRef.current = false;
    };
  }, [trackKey, controls, reduceMotion]);

  // Tags for the same track can land after the swap; the swap itself reads the latest values.
  useEffect(() => {
    if (swappingRef.current) return;
    setShown({ title, artist, album });
  }, [title, artist, album]);

  return (
    <motion.div
      initial={{ opacity: 1, y: 0 }}
      animate={controls}
      className="flex flex-col items-center gap-1 w-full"
    >
      <MarqueeText
        text={shown.title}
        className="text-base font-semibold text-white/90 w-full"
        centered
      />
      {shown.artist && (
        <div className="text-sm text-white/55 text-center w-full truncate">{shown.artist}</div>
      )}
      {shown.album && (
        <div className="text-xs text-white/35 text-center w-full truncate">{shown.album}</div>
      )}
    </motion.div>
  );
}
