import { motion, AnimatePresence } from "motion/react";
import { Ban } from "lucide-react";
import { QuickEnqueueButton, QuickEnqueuePinnedChip } from "../LinkChips";
import { UrlInputPacer } from "../DownloadJobQueuePanel";
import type { useDownloaderView } from "../useDownloaderView";
import { normalizeYouTubeUrlForCompare } from "../../../youtubeUrl";
import { STORAGE_BLOCK_TIP } from "./storageBlockTip";

type View = ReturnType<typeof useDownloaderView>;

/** Children of the centered url-input motion wrapper; the wrapper stays in the parent so AnimatePresence can see its exit. */
export function UrlInputContent({ d }: { d: View }) {
  return (
    <>
      <AnimatePresence>
        {!d.downloadStartPending &&
          !d.showUrlBubble &&
          d.urlSourceHint === "clipboard" &&
          d.clipboardPastedHint && (
          <motion.p
            key="clipboard-pasted-hint"
            initial={{ opacity: 0, y: 6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
            className="pb-3 text-center text-[9px] font-bold uppercase tracking-[0.22em] text-stone-500"
          >
            Pasted from clipboard
          </motion.p>
        )}
        {!d.downloadStartPending &&
          !d.showUrlBubble &&
          d.urlSourceHint === "explorer" && (
          <motion.p
            key="explorer-added-hint"
            initial={{ opacity: 0, y: 6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.35, ease: [0.23, 1, 0.32, 1] }}
            className="pb-3 text-center text-[9px] font-bold uppercase tracking-[0.22em] text-stone-500"
          >
            Added from watch page
          </motion.p>
        )}
      </AnimatePresence>
      <AnimatePresence mode="wait" initial={false}>
        {d.downloadStartPending ? (
          <motion.p
            key="starting-soon"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
            className="w-full text-center text-lg font-black uppercase tracking-[0.18em] text-stone-100 sm:text-xl"
            aria-live="polite"
          >
            <span className="inline-flex items-baseline gap-0.5">
              Starting soon
              <motion.span
                aria-hidden
                className="inline-flex gap-0.5"
                initial="rest"
                animate="pulse"
              >
                {[0, 1, 2].map((i) => (
                  <motion.span
                    key={i}
                    className="inline-block"
                    variants={{
                      rest: { opacity: 0.25 },
                      pulse: { opacity: [0.25, 1, 0.25] },
                    }}
                    transition={{
                      duration: 1.1,
                      repeat: Infinity,
                      ease: "easeInOut",
                      delay: i * 0.18,
                    }}
                  >
                    .
                  </motion.span>
                ))}
              </motion.span>
            </span>
          </motion.p>
        ) : (
          <motion.div
            key="url-field"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
            className="w-full cursor-text"
            onClick={() => d.handleUrlClick()}
            role="presentation"
          >
            <input
              ref={d.urlInputRef}
              type="text"
              value={d.url}
              onChange={(e) => d.handleUrlChange(e.target.value)}
              onFocus={d.handleUrlFocus}
              onBlur={d.handleUrlBlur}
              onPaste={(e) => d.handleUrlPaste(e)}
              placeholder="Paste link"
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              className={
                d.url.trim()
                  ? "w-full border-none bg-transparent text-center text-sm font-semibold tracking-tight text-stone-100 outline-none transition-colors sm:text-base"
                  : "w-full border-none bg-transparent text-center text-lg font-black uppercase tracking-[0.18em] text-stone-100 outline-none transition-colors placeholder:text-stone-700 sm:text-xl"
              }
            />
          </motion.div>
        )}
      </AnimatePresence>
      {!d.downloadStartPending && d.clipboardOfferUrl && (
        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 pt-3 text-center">
          <span className="text-[8px] font-black uppercase tracking-[0.2em] text-stone-500">
            Clipboard has a YouTube link:
          </span>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={d.applyClipboardOffer}
            className="text-[8px] font-black uppercase tracking-[0.2em] text-[color:var(--accent)] hover:opacity-80"
          >
            Use it?
          </button>
        </div>
      )}
      <div className="mt-5 flex flex-col items-center gap-3">
        <UrlInputPacer
          expanded={d.isFocused || d.metadataLoading || d.downloadStartPending}
          loading={d.metadataLoading || d.downloadStartPending}
        />
        <AnimatePresence initial={false}>
          {d.metadataLoading && !d.downloadStartPending && (
            <motion.p
              key="url-fetch-status"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 2 }}
              transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
              className="text-center text-[10px] font-bold uppercase tracking-[0.2em] text-stone-500"
              aria-live="polite"
            >
              Fetching details…
            </motion.p>
          )}
        </AnimatePresence>
        {d.downloadStartPending ? (
          <button
            type="button"
            onClick={d.handleStopActiveDownload}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[10px] font-black uppercase tracking-[0.28em] text-stone-500 transition-colors hover:text-stone-200"
          >
            <Ban size={12} strokeWidth={2.5} aria-hidden />
            Cancel
          </button>
        ) : null}
      </div>
      {d.metadataError && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative z-50 pt-4 text-center"
        >
          <span className="inline-block max-w-lg truncate rounded-full border border-red-400/10 bg-red-400/5 px-3 py-1.5 text-[9px] font-black uppercase tracking-[0.2em] text-red-400">
            {d.metadataError}
          </span>
        </motion.div>
      )}
      {!d.anyDownloading &&
        d.showQueueAddToolbar &&
        d.url.startsWith("http") &&
        !d.metadataLoading && (
        <div className="mt-6 flex w-full max-w-md flex-col items-stretch gap-2 px-2 mx-auto">
          {d.pinnedQuickEnqueueUrls.length > 0 && (
            <div className="flex w-full flex-col gap-1.5">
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
          <QuickEnqueueButton
            disabled={d.storageBlocksNewDownloads}
            disabledReason={STORAGE_BLOCK_TIP}
            onClick={() => void d.handleQuickEnqueueFromClipboard()}
            alwaysOpen
            className="mx-auto"
          />
          <div className="pointer-events-none flex h-10 w-full shrink-0 items-start justify-center overflow-hidden pt-0.5 text-center">
            <AnimatePresence mode="wait" initial={false}>
              {d.quickEnqueueHint === "empty" && (
                <motion.p
                  key="qe-empty-c"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
                  className="line-clamp-2 w-full px-2 text-[8px] font-bold uppercase leading-snug tracking-[0.18em] text-stone-500"
                >
                  No YouTube link in clipboard
                </motion.p>
              )}
              {d.quickEnqueueHint === "conflict" && (
                <motion.p
                  key="qe-conflict-c"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
                  className="line-clamp-2 w-full px-2 text-[8px] font-bold uppercase leading-snug tracking-[0.18em] text-stone-500"
                >
                  Same link as above or already queued / downloading
                </motion.p>
              )}
              {d.quickEnqueueHint === "library_skip" && (
                <motion.p
                  key="qe-lib-c"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
                  className="line-clamp-2 w-full px-2 text-[8px] font-bold uppercase leading-snug tracking-[0.18em] text-stone-500"
                >
                  Already in library (skipped)
                </motion.p>
              )}
              {d.quickEnqueueHint === "storage_full" && (
                <motion.p
                  key="qe-storage-c"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
                  className="line-clamp-3 w-full px-2 text-[8px] font-bold uppercase leading-snug tracking-[0.18em] text-stone-500"
                >
                  Library storage is full. Free space in Settings or use an external folder.
                </motion.p>
              )}
              {d.quickEnqueueHint === "wait_metadata" && (
                <motion.p
                  key="qe-wait-c"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
                  className="line-clamp-2 w-full px-2 text-[8px] font-bold uppercase leading-snug tracking-[0.18em] text-stone-500"
                >
                  Wait for the current link to finish loading before queueing another
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        </div>
      )}
    </>
  );
}
