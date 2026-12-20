import { useCallback, useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { buildDownloadJobOptions } from "../../../downloadQueue";
import type { DuplicateMatch } from "../../../duplicateDownload";
import { setDownloaderReplayHandlers } from "../../../features/downloader/downloaderReplayRegistry";
import { isDevReplaySimulateActive } from "../../../lib/devLastDownloadBatch";
import { applyReplaceBeforeDownload } from "../../../replaceLibraryDownload";
import { useRuforgeStore } from "../../../store/ruforgeStore";
import type { RuforgeSettings } from "../../../store/types";
import type { DuplicateDownloadChoice } from "../../DuplicateDownloadDialog";
import type { useDownloadEnqueue } from "./useDownloadEnqueue";
import type { useDownloadStart } from "./useDownloadStart";
import type { useQuickEnqueue } from "./useQuickEnqueue";
import type { useUrlField } from "./useUrlField";

type DownloaderReplayInput = {
  settingsRef: MutableRefObject<RuforgeSettings>;
  internalDir: string;
  promptDuplicateChoice: (match: DuplicateMatch) => Promise<DuplicateDownloadChoice>;
  enqueue: Pick<
    ReturnType<typeof useDownloadEnqueue>,
    "resolveDuplicate" | "promoteStagedBarToDownloadQueue"
  >;
  handleDownloadClick: ReturnType<typeof useDownloadStart>["handleDownloadClick"];
  urlField: Pick<
    ReturnType<typeof useUrlField>,
    "applyClipboardYoutubeUrl" | "handleUrlChange" | "setClipboardPastedHint"
  >;
  quick: Pick<
    ReturnType<typeof useQuickEnqueue>,
    "handleQuickEnqueueFromClipboard" | "handleDroppedYoutubeUrls"
  >;
  setPlaylistItemAudioOverrides: Dispatch<SetStateAction<Record<string, boolean>>>;
};

/** Registers the dev replay hooks that drive the hero without real input. */
export function useDownloaderReplay({
  settingsRef,
  internalDir,
  promptDuplicateChoice,
  enqueue: { resolveDuplicate, promoteStagedBarToDownloadQueue },
  handleDownloadClick,
  urlField: { applyClipboardYoutubeUrl, handleUrlChange, setClipboardPastedHint },
  quick: { handleQuickEnqueueFromClipboard, handleDroppedYoutubeUrls },
  setPlaylistItemAudioOverrides,
}: DownloaderReplayInput) {
  const outputDir = useRuforgeStore((s) => s.outputDir);
  const notify = useRuforgeStore((s) => s.notify);
  const saveToInternal = useRuforgeStore((s) => s.saveToInternal);
  const enqueueDownload = useRuforgeStore((s) => s.enqueueDownload);

  const replayExplorerAdd = useCallback(
    async (targetUrl: string) => {
      const s = settingsRef.current;
      const outputPath = saveToInternal ? internalDir : outputDir;
      const duplicate = await resolveDuplicate(targetUrl);
      if (duplicate) {
        if (s.skipDuplicatesAutomatically) {
          notify(
            "Already in library (skipped). Turn off Skip duplicates to choose.",
            "info",
          );
          return;
        }
        const choice = await promptDuplicateChoice(duplicate);
        if (choice === "cancel") return;
        const replaced = await applyReplaceBeforeDownload(targetUrl, choice);
        if (!replaced.ok) {
          notify(replaced.reason, "warning");
          return;
        }
        const options = buildDownloadJobOptions(s, outputPath, choice);
        enqueueDownload(targetUrl, options, {
          approval: "held",
          mirrorHeroUrl: true,
          heroUrlSourceHint: "explorer",
          enqueueSource: "explorerAdd",
          ...(isDevReplaySimulateActive() ? { devSimulateDownload: true } : {}),
        });
        return;
      }
      const options = buildDownloadJobOptions(s, outputPath, "replace");
      enqueueDownload(targetUrl, options, {
        approval: "held",
        mirrorHeroUrl: true,
        heroUrlSourceHint: "explorer",
        enqueueSource: "explorerAdd",
        ...(isDevReplaySimulateActive() ? { devSimulateDownload: true } : {}),
      });
    },
    [
      enqueueDownload,
      saveToInternal,
      internalDir,
      outputDir,
      resolveDuplicate,
      promptDuplicateChoice,
      notify,
      settingsRef,
    ],
  );

  useEffect(() => {
    setDownloaderReplayHandlers({
      handleDownloadClick,
      applyClipboardYoutubeUrl,
      handleUrlChange,
      promoteStagedBarToDownloadQueue,
      handleQuickEnqueueFromClipboard,
      handleDroppedYoutubeUrls,
      replayExplorerAdd,
      setPlaylistItemAudioOverrides,
      setClipboardPastedHint,
    });
    return () => setDownloaderReplayHandlers(null);
  }, [
    setClipboardPastedHint,
    setPlaylistItemAudioOverrides,
    handleDownloadClick,
    applyClipboardYoutubeUrl,
    handleUrlChange,
    promoteStagedBarToDownloadQueue,
    handleQuickEnqueueFromClipboard,
    handleDroppedYoutubeUrls,
    replayExplorerAdd,
  ]);
}
