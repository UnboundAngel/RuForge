import { useCallback, type RefObject } from "react";
import { flushSync } from "react-dom";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useUrlDropIntake } from "@/features/downloader/useUrlDropIntake";
import { getYoutubeUrlDropHandler } from "@/features/downloader/youtubeUrlDropRegistry";

export function useMainUrlDrop(mainContentRef: RefObject<HTMLElement | null>) {
  const notify = useRuforgeStore((s) => s.notify);
  const openDownloader = useRuforgeStore((s) => s.openDownloader);
  const downloaderDuplicateDialogOpen = useRuforgeStore((s) => s.downloaderDuplicateDialogOpen);

  const { bindRef: bindMainWindowUrlDrop, isDragOver: isMainUrlDropHover } = useUrlDropIntake({
    duplicateModalOpen: downloaderDuplicateDialogOpen,
    onDroppedYoutubeUrls: async (urls) => {
      flushSync(() => {
        openDownloader();
      });
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      });
      const h = getYoutubeUrlDropHandler();
      if (!h) {
        notify("Drop could not be handled. Open Downloads and try again.");
        return;
      }
      await h(urls);
    },
    toastNoSupportedUrl: () => notify("No supported URL in drop."),
    toastModalBlocked: () => notify("Finish current dialog first."),
  });

  const assignMainScrollAndUrlDropRef = useCallback(
    (node: HTMLElement | null) => {
      mainContentRef.current = node;
      bindMainWindowUrlDrop(node);
    },
    [mainContentRef, bindMainWindowUrlDrop],
  );

  return { assignMainScrollAndUrlDropRef, isMainUrlDropHover };
}
