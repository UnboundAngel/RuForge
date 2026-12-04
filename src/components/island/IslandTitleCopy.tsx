import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";

import { HoverMarqueeText } from "@/components/music/HoverMarqueeText";
import { displaySongTitle } from "@/components/music/musicTitleDisplay";

/** Shows the cleaned song name but copies the raw title, which is what a search elsewhere needs. */
export function IslandTitleCopy({
  title,
  artist,
  trackKey,
}: {
  title: string;
  artist?: string | null;
  trackKey: string;
}) {
  // Only trim upload noise when the artist line beside it already carries the artist.
  const shown = artist ? displaySongTitle(title, artist) : title;
  const [copied, setCopied] = useState(false);
  const hideRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (hideRef.current) clearTimeout(hideRef.current);
    },
    [],
  );

  const handleCopy = useCallback(
    async (e: MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      try {
        await writeText(title);
      } catch {
        try {
          await navigator.clipboard.writeText(title);
        } catch {
          return;
        }
      }
      setCopied(true);
      if (hideRef.current) clearTimeout(hideRef.current);
      hideRef.current = setTimeout(() => setCopied(false), 1600);
    },
    [title],
  );

  return (
    <div className="relative min-w-0 flex-1">
      <button
        type="button"
        className="block w-full min-w-0 cursor-pointer text-left transition-[color] duration-150 hover:text-white/90"
        aria-label={`Copy title: ${title}`}
        onClick={handleCopy}
      >
        <HoverMarqueeText
          text={shown}
          className="text-[16px] font-medium leading-tight text-white"
          layoutKey={trackKey}
        />
      </button>
      <AnimatePresence>
        {copied ? (
          <motion.span
            key="copied"
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -2 }}
            transition={{ duration: 0.15 }}
            className="pointer-events-none absolute left-0 top-full z-20 mt-0.5 text-[11px] tracking-wide text-zinc-400"
          >
            Copied
          </motion.span>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
