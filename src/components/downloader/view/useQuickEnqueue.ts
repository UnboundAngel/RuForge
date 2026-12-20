import { useCallback, useEffect, useState, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { DuplicateMatch } from "../../../duplicateDownload";
import { readClipboardYouTubeUrl } from "../../../downloaderClipboardYoutube";
import {
  setYoutubeUrlDropHandler,
  type YoutubeUrlDropHandler,
} from "../../../features/downloader/youtubeUrlDropRegistry";
import { STORAGE_FULL_NOTIFY } from "../../../lib/storageBlocks";
import { recordStorageFullRefusal } from "../../../notifications/sources/downloadItems";
import { applyReplaceBeforeDownload } from "../../../replaceLibraryDownload";
import { useRuforgeStore } from "../../../store/ruforgeStore";
import type { RuforgeSettings } from "../../../store/types";
import { deliverUserNotification } from "../../../systemNotify";
import { canonicalYouTubeDownloaderUrl, youtubeUrlsMatch } from "../../../youtubeUrl";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import type { DuplicateDownloadChoice } from "../../DuplicateDownloadDialog";
import { applyHeroUrl } from "../applyHeroUrl";
import { urlConflictsWithActiveDownloader } from "../downloaderUrlConflict";
import type { QuickEnqueueHint, useDownloadEnqueue } from "./useDownloadEnqueue";

type QuickEnqueueInput = {
  settingsRef: MutableRefObject<RuforgeSettings>;
  storageBlocksNewDownloads: boolean;
  setQuickEnqueueHint: Dispatch<SetStateAction<QuickEnqueueHint>>;
  promptDuplicateChoice: (match: DuplicateMatch) => Promise<DuplicateDownloadChoice>;
  enqueue: Pick<
    ReturnType<typeof useDownloadEnqueue>,
    "enqueueDownloadOnly" | "resolveDuplicate" | "promoteStagedBarToDownloadQueue"
  >;
  setPlaylistItemAudioOverrides: Dispatch<SetStateAction<Record<string, boolean>>>;
  setClipboardPastedHint: Dispatch<SetStateAction<boolean>>;
  setClipboardOfferUrl: Dispatch<SetStateAction<string | null>>;
};

export function useQuickEnqueue({
  settingsRef,
  storageBlocksNewDownloads,
  setQuickEnqueueHint,
  promptDuplicateChoice,
  enqueue: { enqueueDownloadOnly, resolveDuplicate, promoteStagedBarToDownloadQueue },
  setPlaylistItemAudioOverrides,
  setClipboardPastedHint,
  setClipboardOfferUrl,
}: QuickEnqueueInput) {
  const notify = useRuforgeStore((s) => s.notify);
  const downloadJobs = useRuforgeStore((s) => s.downloadJobs);
  const [pinnedQuickEnqueueUrls, setPinnedQuickEnqueueUrls] = useState<string[]>([]);

  useEffect(() => {
    setPinnedQuickEnqueueUrls((prev) =>
      prev.filter((u) => downloadJobs.some((j) => youtubeUrlsMatch(j.url, u))),
    );
  }, [downloadJobs]);

  const insertPinnedQuickEnqueueUrl = useCallback((targetUrl: string) => {
    const canon = canonicalYouTubeDownloaderUrl(targetUrl) ?? targetUrl.trim();
    setPinnedQuickEnqueueUrls((prev) => {
      if (prev.some((x) => youtubeUrlsMatch(x, canon))) return prev;
      return [canon, ...prev];
    });
  }, []);

  const removePinnedQuickEnqueueUrl = useCallback((targetUrl: string) => {
    setPinnedQuickEnqueueUrls((prev) => prev.filter((x) => !youtubeUrlsMatch(x, targetUrl)));
  }, []);

  const copyUrlToClipboard = useCallback(async (targetUrl: string) => {
    try {
      await writeText(targetUrl);
    } catch {
      try {
        await navigator.clipboard.writeText(targetUrl);
      } catch {
        /* ignore */
      }
    }
  }, []);

  /** App.tsx opens the downloader overlay before invoking (main-webview intake). */
  const handleDroppedYoutubeUrls = useCallback(
    async (urls: readonly string[]) => {
      if (urls.length === 0) return;
      if (storageBlocksNewDownloads) {
        void deliverUserNotification(
          { dedupeKey: "storage-full", body: STORAGE_FULL_NOTIFY, kind: "warning" },
          notify,
        );
        recordStorageFullRefusal(urls.length === 1 ? { url: urls[0] } : undefined);
        return;
      }

      const st = useRuforgeStore.getState();
      const mainEmpty = !st.url.trim();

      const enqueueViaQuickPath = async (videoUrl: string) => {
        if (storageBlocksNewDownloads) return;

        const s2 = useRuforgeStore.getState();
        if (urlConflictsWithActiveDownloader(videoUrl, s2.url, s2.downloadJobs)) {
          setQuickEnqueueHint("conflict");
          return;
        }

        const duplicate = await resolveDuplicate(videoUrl);
        const approval = s2.downloadJobs.some((j) => j.status === "downloading")
          ? ("pending" as const)
          : ("held" as const);

        if (!duplicate) {
          enqueueDownloadOnly(videoUrl, "replace", {
            approval,
            enqueueSource: "urlDrop",
          });
          insertPinnedQuickEnqueueUrl(videoUrl);
          return;
        }
        if (settingsRef.current.skipDuplicatesAutomatically) {
          setQuickEnqueueHint("library_skip");
          return;
        }

        const choice = await promptDuplicateChoice(duplicate);
        if (choice === "cancel") return;

        const replaced = await applyReplaceBeforeDownload(videoUrl, choice);
        if (!replaced.ok) {
          notify(replaced.reason, "warning");
          return;
        }
        enqueueDownloadOnly(videoUrl, choice, {
          approval,
          enqueueSource: "urlDrop",
        });
        insertPinnedQuickEnqueueUrl(videoUrl);
      };

      if (!mainEmpty) {
        await promoteStagedBarToDownloadQueue();
      }

      let queued: readonly string[] = urls;
      if (mainEmpty) {
        applyHeroUrl(urls[0], "drop");
        setPlaylistItemAudioOverrides({});
        setClipboardPastedHint(false);
        setClipboardOfferUrl(null);
        queued = urls.slice(1);
      }
      for (const u of queued) await enqueueViaQuickPath(u);
    },
    [
      storageBlocksNewDownloads,
      notify,
      resolveDuplicate,
      enqueueDownloadOnly,
      promptDuplicateChoice,
      insertPinnedQuickEnqueueUrl,
      promoteStagedBarToDownloadQueue,
      settingsRef,
      setQuickEnqueueHint,
      setPlaylistItemAudioOverrides,
      setClipboardPastedHint,
      setClipboardOfferUrl,
    ],
  );

  useEffect(() => {
    const run: YoutubeUrlDropHandler = (urls) => {
      void handleDroppedYoutubeUrls(urls);
    };
    setYoutubeUrlDropHandler(run);
    return () => {
      setYoutubeUrlDropHandler(null);
    };
  }, [handleDroppedYoutubeUrls]);

  const handleQuickEnqueueFromClipboard = useCallback(async (injectedUrl?: string) => {
    if (storageBlocksNewDownloads) {
      setQuickEnqueueHint("storage_full");
      return;
    }

    const clipUrl = injectedUrl ?? (await readClipboardYouTubeUrl());
    if (!clipUrl) {
      setQuickEnqueueHint("empty");
      return;
    }
    const st = useRuforgeStore.getState();
    if (urlConflictsWithActiveDownloader(clipUrl, st.url, st.downloadJobs)) {
      setQuickEnqueueHint("conflict");
      return;
    }

    await promoteStagedBarToDownloadQueue();

    const duplicate = await resolveDuplicate(clipUrl);
    const st0 = useRuforgeStore.getState();
    const approval = st0.downloadJobs.some((j) => j.status === "downloading")
      ? ("pending" as const)
      : ("held" as const);

    if (!duplicate) {
      enqueueDownloadOnly(clipUrl, "replace", {
        approval,
        enqueueSource: "quickEnqueueClipboard",
      });
      insertPinnedQuickEnqueueUrl(clipUrl);
      setQuickEnqueueHint(null);
      return;
    }
    if (settingsRef.current.skipDuplicatesAutomatically) {
      setQuickEnqueueHint("library_skip");
      return;
    }

    const choice = await promptDuplicateChoice(duplicate);
    if (choice === "cancel") return;
    const replaced = await applyReplaceBeforeDownload(clipUrl, choice);
    if (!replaced.ok) {
      notify(replaced.reason, "warning");
      return;
    }
    enqueueDownloadOnly(clipUrl, choice, {
      approval,
      enqueueSource: "quickEnqueueClipboard",
    });
    insertPinnedQuickEnqueueUrl(clipUrl);
    setQuickEnqueueHint(null);
  }, [
    storageBlocksNewDownloads,
    resolveDuplicate,
    enqueueDownloadOnly,
    notify,
    promptDuplicateChoice,
    insertPinnedQuickEnqueueUrl,
    promoteStagedBarToDownloadQueue,
    settingsRef,
    setQuickEnqueueHint,
  ]);

  return {
    pinnedQuickEnqueueUrls,
    setPinnedQuickEnqueueUrls,
    removePinnedQuickEnqueueUrl,
    copyUrlToClipboard,
    handleDroppedYoutubeUrls,
    handleQuickEnqueueFromClipboard,
  };
}
