import { motion, AnimatePresence } from "motion/react";
import { QuickEnqueueButton, QuickEnqueuePinnedChip, DownloaderUrlChip } from "../LinkChips";
import type { useDownloaderView } from "../useDownloaderView";
import { normalizeYouTubeUrlForCompare, youtubeUrlsMatch } from "../../../youtubeUrl";
import { STORAGE_BLOCK_TIP } from "./storageBlockTip";

type View = ReturnType<typeof useDownloaderView>;

/** Children of the pinned top-left motion wrapper; the wrapper stays in the parent so AnimatePresence can see its exit. */
export function TopLeftChromeContent({ d }: { d: View }) {
  // With an empty bar (after a reload) the chip shows the link the waiting queue came from.
  const chipUrl = d.showMainUrlChip ? d.url : !d.url.trim() ? d.queueLink : null;
  const chipRemovesQueue = Boolean(chipUrl && d.queueLink && youtubeUrlsMatch(chipUrl, d.queueLink));
  return (
    <>
      {chipUrl && (
        <DownloaderUrlChip
          url={chipUrl}
          copied={d.urlBubbleCopied}
          pasted={d.clipboardPastedHint}
          onPasteFromClipboard={() => void d.handleUrlClipPaste()}
          onCopy={() => void d.handleUrlClipCopy(chipUrl)}
          onClear={chipRemovesQueue ? () => void d.removeQueued() : d.handleClearUrl}
          clearLabel={chipRemovesQueue ? "Remove from queue" : undefined}
          audioWarning={d.showAudioWarning}
        />
      )}

      {!d.anyDownloading && d.showQueueAddToolbar && d.pinnedQuickEnqueueUrls.length > 0 && (
        <div className="pointer-events-auto flex w-full flex-col gap-1.5">
          {d.pinnedQuickEnqueueUrls.map((u) => (
            <QuickEnqueuePinnedChip
              key={normalizeYouTubeUrlForCompare(u)}
              url={u}
              onRemove={() => d.removePinnedQuickEnqueueUrl(u)}
              copyUrl={d.copyUrlToClipboard}
            />
          ))}
        </div>
      )}

      {!d.anyDownloading && d.showQueueAddToolbar && (
        <QuickEnqueueButton
          disabled={d.storageBlocksNewDownloads}
          disabledReason={STORAGE_BLOCK_TIP}
          onClick={() => void d.handleQuickEnqueueFromClipboard()}
          className="self-start"
        />
      )}

      {!d.anyDownloading && d.showQueueAddToolbar && (
        <div className="pointer-events-none flex h-10 w-full shrink-0 items-start overflow-hidden px-0.5 pt-0.5">
          <AnimatePresence mode="wait" initial={false}>
            {d.quickEnqueueHint === "empty" && (
              <motion.p
                key="qe-empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
                className="line-clamp-2 w-full text-[8px] font-bold uppercase leading-snug tracking-[0.18em] text-stone-500"
              >
                No YouTube link in clipboard
              </motion.p>
            )}
            {d.quickEnqueueHint === "conflict" && (
              <motion.p
                key="qe-conflict"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
                className="line-clamp-2 w-full text-[8px] font-bold uppercase leading-snug tracking-[0.18em] text-stone-500"
              >
                Same link as the bar or already queued / downloading
              </motion.p>
            )}
            {d.quickEnqueueHint === "library_skip" && (
              <motion.p
                key="qe-lib"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
                className="line-clamp-2 w-full text-[8px] font-bold uppercase leading-snug tracking-[0.18em] text-stone-500"
              >
                Already in library (skipped). Turn off Skip duplicates to choose.
              </motion.p>
            )}
            {d.quickEnqueueHint === "storage_full" && (
              <motion.p
                key="qe-storage"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
                className="line-clamp-3 w-full text-[8px] font-bold uppercase leading-snug tracking-[0.18em] text-stone-500"
              >
                Library storage is full. Free space in Settings or use an external folder.
              </motion.p>
            )}
            {d.quickEnqueueHint === "wait_metadata" && (
              <motion.p
                key="qe-wait"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
                className="line-clamp-2 w-full text-[8px] font-bold uppercase leading-snug tracking-[0.18em] text-stone-500"
              >
                Wait for the current link to finish loading before queueing another
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      )}
    </>
  );
}
