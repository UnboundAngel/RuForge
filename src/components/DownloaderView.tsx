import { motion, AnimatePresence, LayoutGroup } from "motion/react";
import { Ban, Download, Info, Trash2 } from "lucide-react";
import { DuplicateDownloadDialog } from "./DuplicateDownloadDialog";
import { downloadSubtitleLangLabel } from "../store/types";
import {
  formatHeroDownloadSpeed,
  sanitizeCarouselDisplayTitle,
} from "./downloader/downloaderFormat";
import { HeroFormatSwitch } from "./downloader/HeroFormatSwitch";
import { HeroStats } from "./downloader/HeroStats";
import { HeroPlaylistList } from "./downloader/HeroPlaylistList";
import { BROWSER_OPTIONS } from "./downloader/downloaderConstants";
import { ImmersiveDownloadHero } from "./downloader/ImmersiveDownloadHero";
import { resolveImmersiveDownloadPhase } from "./downloader/immersiveDownloadPhase";
import { MultiDownloadSlotCarousel } from "./downloader/MultiDownloadSlotCarousel";
import { playlistCardKey } from "@/lib/playlistCardKey";
import { HeroBatchProgress } from "./downloader/HeroBatchProgress";
import { DownloadToolsOffer } from "./downloader/DownloadToolsOffer";
import { useDownloadSetupShown } from "./downloader/downloaderState";
import { StorageBlockNote } from "./downloader/StorageBlockNote";
import { YtdlpUpdateBanner } from "./downloader/YtdlpUpdateBanner";
import { jobHasDownloadTransferStarted } from "../downloadQueue";
import { useDownloaderView, type DownloaderViewProps } from "./downloader/useDownloaderView";
import { resolveIdleHero } from "./downloader/resolveIdleHero";
import { resolveHeroSize } from "./downloader/resolveHeroSize";
import { TopLeftChromeContent } from "./downloader/view/TopLeftChromeContent";
import { UrlInputContent } from "./downloader/view/UrlInputContent";
import { STORAGE_BLOCK_TIP } from "./downloader/view/storageBlockTip";

const QUIET_ACTION =
  "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-[10px] font-black uppercase tracking-[0.28em] text-stone-500 transition-colors hover:text-stone-200";

export const DownloaderView = (props: DownloaderViewProps) => {
  const d = useDownloaderView(props);
  const setup = useDownloadSetupShown();

  const idleHero = !d.showImmersiveDownload ? resolveIdleHero(d) : null;

  const displayHero = d.batchQueuePlaylistView ?? idleHero;
  const heroSize = resolveHeroSize(d, displayHero);

  const bigProgressPctRaw = d.progress?.percentage ?? 0;
  const bigProgressPct = Number.isFinite(bigProgressPctRaw)
    ? Math.min(100, Math.max(0, bigProgressPctRaw))
    : 0;
  const heroSpeedLabel = formatHeroDownloadSpeed(d.progress?.speed);
  const immersiveTitle =
    sanitizeCarouselDisplayTitle(d.progress?.currentItemTitle) ||
    sanitizeCarouselDisplayTitle(d.focusedJob?.metadata?.title) ||
    sanitizeCarouselDisplayTitle(d.focusedJob?.title) ||
    "Download";
  const immersiveTransferStarted = d.focusedJob
    ? jobHasDownloadTransferStarted(d.focusedJob)
    : bigProgressPct > 0 || d.progress?.status === "processing";
  const immersivePhase = resolveImmersiveDownloadPhase({
    transferStarted: immersiveTransferStarted,
    progressStatus: d.progress?.status,
    percentage: bigProgressPct,
    hasLiveSpeed: Boolean(heroSpeedLabel),
  });

  const downloadCarouselItems =
    d.collectionDownloadCarousel?.items ??
    (d.focusedJob?.metadata?.isPlaylist && d.focusedJob.metadata.playlistItems
      ? d.focusedJob.metadata.playlistItems
      : null);
  const downloadCarouselCurrentIndex =
    d.collectionDownloadCarousel?.currentIndex ?? d.progress?.currentIndex ?? 0;
  const isMultiItemDownload = Boolean(downloadCarouselItems && downloadCarouselItems.length > 1);
  const multiDownloadTitle =
    (isMultiItemDownload
      ? downloadCarouselItems?.[downloadCarouselCurrentIndex]?.title
      : null) ||
    d.progress?.currentItemTitle ||
    downloadCarouselItems?.[downloadCarouselCurrentIndex]?.title ||
    "";

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      {d.replaceDialogOpen && d.replaceDialogMatch && (
        <DuplicateDownloadDialog
          open
          videoTitle={d.replaceDialogMatch.file.name ?? d.videoInfo?.title}
          match={d.replaceDialogMatch}
          onChoose={d.handleDuplicateChoice}
        />
      )}
      {d.heroBackdropThumb.trim() && !d.metadataLoading ? (
        <div className="absolute inset-0 z-0 overflow-hidden">
          <AnimatePresence mode="sync" initial={false}>
            <motion.div
              key={d.heroBackdropThumb.trim()}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.55, ease: [0.23, 1, 0.32, 1], delay: 0.12 }}
              className="absolute inset-0"
            >
              <img
                src={d.heroBackdropThumb.trim()}
                alt=""
                className="h-full w-full object-cover opacity-40 blur-[12px] saturate-[1.1]"
              />
            </motion.div>
          </AnimatePresence>
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[color:var(--rf-surface-deep)]/80 via-transparent to-[color:var(--rf-surface-deep)]" />
        </div>
      ) : null}
      <div className="relative z-10 flex h-full flex-col p-4 sm:p-10 lg:p-16">
        <AnimatePresence>
          {d.showYtdlpStrip && (!d.anyDownloading || d.ytdlpUpdating) && (
            <YtdlpUpdateBanner
              key="ytdlp-update-strip"
              status={d.ytdlpUpdateStatus}
              percent={d.ytdlpUpdatePercent}
              updating={d.ytdlpUpdating}
              done={d.ytdlpUpdateJustFinished}
              invokeError={d.ytdlpUpdateInvokeError}
              onUpdate={() => void d.downloadYtdlpUpdateNow()}
              onDismiss={d.dismissYtdlpUpdateBanner}
            />
          )}
        </AnimatePresence>
        <div className="relative hidden min-h-[3.25rem] shrink-0 min-[800px]:block">
          <AnimatePresence initial={false}>
            {!setup && !d.anyDownloading && !d.url.startsWith("http") && !d.queueBrowsingHidesUrlChrome && (
              <motion.div
                key="browser-cookie-strip"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
                className="absolute inset-x-0 top-0 mb-4 flex flex-col items-center gap-2 sm:mb-8 sm:gap-4"
              >
                <div
                  role="radiogroup"
                  aria-label="Cookie source"
                  className="flex flex-wrap justify-center gap-0.5 rounded-full bg-[color:var(--rf-field)] p-1"
                >
                  {BROWSER_OPTIONS.map((opt) => {
                    const active = d.browserContextUi === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        data-tooltip={opt.hint}
                        onClick={() => d.handleBrowserChange(opt.value)}
                        className={`relative h-7 rounded-full px-3.5 text-[11px] font-semibold tracking-wide transition-colors duration-150 active:scale-[0.97] ${
                          active ? "text-[color:var(--rf-on-accent)]" : "text-stone-400 hover:text-stone-100"
                        }`}
                      >
                        {active ? (
                          <motion.span
                            layoutId="downloader-cookie-source"
                            className="absolute inset-0 rounded-full bg-[color:var(--accent)]"
                            transition={{ type: "spring", stiffness: 500, damping: 38 }}
                          />
                        ) : null}
                        <span className="relative">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
                <AnimatePresence>
                  {!d.browserContextUi && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="flex items-center gap-1.5 text-[11px] text-stone-500"
                    >
                      <Info size={12} className="shrink-0" />
                      <span>Public videos only. Pick Internal, Firefox or Zen for signed-in content.</span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className="flex min-h-0 w-full flex-1 flex-col justify-center gap-8 sm:gap-12">
          <LayoutGroup id="downloader-url">
            <AnimatePresence mode="sync" initial={false}>
              {d.showTopLeftDownloaderChrome && (
                <motion.div
                  key={d.showUrlBubble ? "url-pill" : "queue-add-tools"}
                  layoutId={d.showUrlBubble ? "downloader-url-chip" : undefined}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={d.urlChipLayoutTransition}
                  className="pointer-events-none absolute left-4 top-12 z-[60] flex w-[min(380px,calc(100vw-2rem))] flex-col items-stretch gap-2 sm:left-6 sm:top-14 lg:left-8 lg:top-14"
                >
                  <TopLeftChromeContent d={d} />
                </motion.div>
              )}
              {!setup && !d.showUrlBubble && !d.anyDownloading && !d.queueBrowsingHidesUrlChrome && (
                <motion.div
                  key="url-input"
                  layout
                  layoutId="downloader-url-chip"
                  transition={d.urlChipLayoutTransition}
                  className="relative group mx-auto hidden w-full max-w-2xl px-4 pt-2 min-[700px]:block sm:pt-4"
                >
                  <UrlInputContent d={d} />
                </motion.div>
              )}
            </AnimatePresence>
            <div className="mx-auto w-full max-w-6xl space-y-6 sm:space-y-10">
              {!d.showImmersiveDownload ? (
                <div className="space-y-6 sm:space-y-10">
                  <AnimatePresence mode="sync" initial={false}>
                    {displayHero ? (
                      <motion.div
                        key="video-details"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.45, ease: [0.23, 1, 0.32, 1] }}
                        className="space-y-4 text-center sm:space-y-7"
                      >
                        {displayHero.title.trim() &&
                        !(
                          displayHero.loading &&
                          (d.metadataLoading || d.downloadStartPending) &&
                          !d.showUrlBubble &&
                          !d.anyDownloading &&
                          !d.queueBrowsingHidesUrlChrome
                        ) ? (
                          <h2
                            className={
                              displayHero.loading
                                ? "line-clamp-2 px-4 text-sm font-bold uppercase tracking-[0.18em] text-stone-500 sm:text-base"
                                : "line-clamp-2 px-4 pb-[0.18em] text-xl font-black leading-[1.12] tracking-tighter text-white sm:text-4xl sm:leading-[1.12] lg:text-6xl"
                            }
                          >
                            {displayHero.title}
                          </h2>
                        ) : null}
                        {!displayHero.loading && (
                          <HeroStats
                            duration={displayHero.duration}
                            bytes={heroSize.heroBytes}
                            isPlaylist={!!displayHero.isPlaylist}
                            videoCount={displayHero.playlistItems?.length ?? 0}
                            keptCount={heroSize.keptCount}
                            sizeGrowing={heroSize.sizeGrowing}
                            queueSize={heroSize.queueSize ?? undefined}
                          />
                        )}
                        {d.showDuplicateBanner && (
                          <motion.div
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="rf-duplicate-banner mx-auto max-w-lg rounded-2xl border border-white/5 bg-[color:var(--rf-surface)]/60 px-6 py-4 text-center backdrop-blur-md"
                            role="status"
                          >
                            <p className="text-[10px] font-black uppercase tracking-[0.3em] text-[#EDD79C]">
                              Already in your library
                            </p>
                            <p className="mt-2 text-[10px] leading-relaxed text-[#EDD79C]/50">
                              {d.duplicateBannerAutoSkip ? (
                                <>
                                  This link matches a video you already have. Download will be skipped
                                  automatically.
                                </>
                              ) : (
                                <>
                                  This link matches a video in your collection. Hit{" "}
                                  <span className="text-[#EDD79C]/80">Download</span> to replace it
                                  or save a copy.
                                </>
                              )}
                            </p>
                          </motion.div>
                        )}
                        {d.playlistDuplicateSummary && !d.batchQueuePlaylistView && (
                          <p className="text-center text-[9px] font-black uppercase tracking-[0.28em] text-stone-500">
                            {d.playlistDuplicateSummary}
                            {d.playlistEnqueuePlan &&
                              d.playlistEnqueuePlan.toDownload.length === 0 &&
                              " · nothing new to download"}
                          </p>
                        )}
                        <motion.div className="space-y-4 pt-4 sm:space-y-5 sm:pt-8">
                          {!displayHero.loading &&
                            d.settings.downloadSubtitles &&
                            d.subLangsForDisplay && (
                            <p className="text-center text-[10px] font-black uppercase tracking-[0.25em] text-stone-500">
                              Captions
                              <span className="mx-2 text-stone-500">·</span>
                              <span className="text-stone-300">
                                {downloadSubtitleLangLabel(d.subLangsForDisplay)}
                              </span>
                            </p>
                          )}
                          {(d.showHeroAudioToggle || d.showPrimaryDownload) && (
                            <div className="mx-auto flex flex-wrap items-center justify-center gap-3">
                              {d.showHeroAudioToggle && (
                                <HeroFormatSwitch
                                  audioOnly={d.heroAudioOnly}
                                  onToggle={d.toggleHeroAudio}
                                />
                              )}
                              {d.showPrimaryDownload && (
                                <button
                                  type="button"
                                  disabled={d.storageBlocksNewDownloads || d.downloadStartPending}
                                  data-tooltip={
                                    d.storageBlocksNewDownloads
                                      ? STORAGE_BLOCK_TIP
                                      : d.downloadStartPending
                                        ? "Download will start when details are ready"
                                        : undefined
                                  }
                                  onClick={d.handleDownloadClick}
                                  className={`flex items-center gap-3 rounded-xl bg-[color:var(--accent)] px-6 py-2.5 text-[9px] font-black uppercase tracking-[0.35em] text-stone-950 transition-all duration-300 hover:scale-[1.03] hover:bg-white disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100 disabled:hover:bg-[color:var(--accent)] sm:gap-4 sm:px-12 sm:py-4 sm:text-xs ${
                                    d.downloadStartPending ? "animate-pulse" : ""
                                  }`}
                                >
                                  <Download size={14} />
                                  {d.downloadStartPending ? "Starting soon…" : "Download"}
                                </button>
                              )}
                              {d.queuedRemovable && !d.downloadStartPending && (
                                <button type="button" onClick={() => void d.removeQueued()} className={QUIET_ACTION}>
                                  <Trash2 size={12} strokeWidth={2.5} aria-hidden />
                                  Remove from queue
                                </button>
                              )}
                            </div>
                          )}
                          {d.focusedJob?.status === "queued" && d.focusedJob.storageBlock && (
                            <StorageBlockNote job={d.focusedJob} className="mt-4 justify-center" />
                          )}
                        </motion.div>
                        {displayHero.isPlaylist && displayHero.playlistItems && (
                          <HeroPlaylistList d={d} items={displayHero.playlistItems} />
                        )}
                      </motion.div>
                    ) : (
                      <motion.div key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                        <DownloadToolsOffer show={setup} />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <motion.div className="relative flex h-full flex-col items-center justify-center">
                  {!isMultiItemDownload ? (
                    <ImmersiveDownloadHero
                      title={immersiveTitle}
                      thumbnail={d.heroBackdropThumb}
                      percentage={bigProgressPct}
                      speedLabel={heroSpeedLabel}
                      eta={d.progress?.eta}
                      phase={immersivePhase}
                      onStop={d.handleStopActiveDownload}
                    />
                  ) : null}
                  {isMultiItemDownload && downloadCarouselItems ? (
                    <div className="flex w-full flex-col items-center gap-5 px-6">
                      <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[color:var(--accent)]">
                        {immersivePhase === "preparing"
                          ? "Preparing download"
                          : immersivePhase === "finishing"
                            ? "Finishing up"
                            : "Downloading"}
                      </p>
                      <div data-downloader-hero-thumb className="w-full max-w-4xl">
                        <MultiDownloadSlotCarousel
                          items={downloadCarouselItems}
                          currentIndex={downloadCarouselCurrentIndex}
                          percentage={
                            immersivePhase === "preparing"
                              ? 0
                              : d.progress?.percentage || 0
                          }
                          speedLabel={
                            immersivePhase === "downloading" ? heroSpeedLabel : null
                          }
                          currentTitle={multiDownloadTitle}
                          playlistKey={
                            d.focusedJob?.metadata?.isPlaylist
                              ? playlistCardKey(d.focusedJob.metadata.title ?? d.focusedJob.title ?? "")
                              : null
                          }
                        />
                      </div>
                      <HeroBatchProgress
                        phase={immersivePhase}
                        pct={bigProgressPct}
                        speedLabel={heroSpeedLabel}
                      />
                      <button type="button" onClick={d.handleStopActiveDownload} className={QUIET_ACTION}>
                        <Ban size={12} strokeWidth={2.5} aria-hidden />
                        Stop download
                      </button>
                    </div>
                  ) : null}
                </motion.div>
              )}
            </div>
          </LayoutGroup>
        </div>
      </div>
    </div>
  );
};
