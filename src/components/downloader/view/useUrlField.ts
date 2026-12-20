import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from "react";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { readClipboardYouTubeUrl } from "../../../downloaderClipboardYoutube";
import { findLibraryDuplicate } from "../../../duplicateDownload";
import { STORAGE_FULL_NOTIFY } from "../../../lib/storageBlocks";
import { recordStorageFullRefusal } from "../../../notifications/sources/downloadItems";
import { useRuforgeStore } from "../../../store/ruforgeStore";
import type { RuforgeSettings } from "../../../store/types";
import { deliverUserNotification } from "../../../systemNotify";
import { extractYouTubeUrlFromText, youtubeUrlsMatch } from "../../../youtubeUrl";
import { useGlobalUrlPaste } from "../useGlobalUrlPaste";
import type { useDownloadEnqueue } from "./useDownloadEnqueue";

type UrlFieldInput = {
  settingsRef: MutableRefObject<RuforgeSettings>;
  storageBlocksNewDownloads: boolean;
  showUrlBubble: boolean;
  setPlaylistItemAudioOverrides: Dispatch<SetStateAction<Record<string, boolean>>>;
  enqueueDownloadOnly: ReturnType<typeof useDownloadEnqueue>["enqueueDownloadOnly"];
};

export function useUrlField({
  settingsRef,
  storageBlocksNewDownloads,
  showUrlBubble,
  setPlaylistItemAudioOverrides,
  enqueueDownloadOnly,
}: UrlFieldInput) {
  const notify = useRuforgeStore((s) => s.notify);
  const url = useRuforgeStore((s) => s.url);
  const setDownloaderUrl = useRuforgeStore((s) => s.setDownloaderUrl);
  const setDownloaderUrlSourceHint = useRuforgeStore((s) => s.setDownloaderUrlSourceHint);
  const setDownloaderMetadataLoading = useRuforgeStore((s) => s.setDownloaderMetadataLoading);
  const setVideoInfo = useRuforgeStore((s) => s.setVideoInfo);
  const setMetadataError = useRuforgeStore((s) => s.setMetadataError);
  const setDownloaderUrlFocused = useRuforgeStore((s) => s.setDownloaderUrlFocused);
  const [clipboardPastedHint, setClipboardPastedHint] = useState(false);
  const [clipboardOfferUrl, setClipboardOfferUrl] = useState<string | null>(null);
  const clipboardReadGenRef = useRef(0);
  const [urlBubbleCopied, setUrlBubbleCopied] = useState(false);
  const urlBubbleCopyResetRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const applyPastedUrl = useCallback(
    (next: string) => {
      const prev = useRuforgeStore.getState().url.trim();
      if (!youtubeUrlsMatch(prev, next)) {
        setVideoInfo(null);
        setMetadataError(null);
        setDownloaderMetadataLoading(true);
      }
      setDownloaderUrl(next);
      setDownloaderUrlSourceHint("clipboard");
      setPlaylistItemAudioOverrides({});
      setClipboardPastedHint(true);
      setClipboardOfferUrl(null);
    },
    [
      setDownloaderUrl,
      setDownloaderUrlSourceHint,
      setVideoInfo,
      setMetadataError,
      setDownloaderMetadataLoading,
      setPlaylistItemAudioOverrides,
    ],
  );

  const applyClipboardYoutubeUrl = useCallback(
    (clipUrl: string) => {
      const currentUrl = useRuforgeStore.getState().url;
      if (youtubeUrlsMatch(currentUrl, clipUrl)) return;
      if (!currentUrl.trim()) applyPastedUrl(clipUrl);
      else setClipboardOfferUrl(clipUrl);
    },
    [applyPastedUrl],
  );

  const readClipboardIntoUrl = useCallback(() => {
    const gen = ++clipboardReadGenRef.current;
    void (async () => {
      const clipUrl = await readClipboardYouTubeUrl();
      if (gen !== clipboardReadGenRef.current) return;
      if (!clipUrl) return;
      applyClipboardYoutubeUrl(clipUrl);
    })();
  }, [applyClipboardYoutubeUrl]);

  const handleUrlFocus = useCallback(() => {
    setDownloaderUrlFocused(true);
    readClipboardIntoUrl();
  }, [setDownloaderUrlFocused, readClipboardIntoUrl]);

  const handleUrlClick = useCallback(() => {
    readClipboardIntoUrl();
  }, [readClipboardIntoUrl]);

  const handleUrlClipPaste = useCallback(() => {
    readClipboardIntoUrl();
  }, [readClipboardIntoUrl]);

  const handleUrlPaste = useCallback(
    (e: ClipboardEvent<HTMLInputElement>) => {
      const extracted = extractYouTubeUrlFromText(e.clipboardData.getData("text"));
      if (!extracted) return;
      e.preventDefault();
      applyPastedUrl(extracted);
    },
    [applyPastedUrl],
  );

  const urlFieldRef = useRef<HTMLInputElement | null>(null);
  useGlobalUrlPaste(urlFieldRef, applyPastedUrl);

  const handleUrlBlur = useCallback(() => {
    clipboardReadGenRef.current += 1;
    setDownloaderUrlFocused(false);
    setClipboardOfferUrl(null);
  }, [setDownloaderUrlFocused]);

  // React fires no blur when a focused input unmounts (the swap to "Starting soon", closing the
  // overlay), which left the focus underline stuck open after the field came back.
  const urlInputRef = useCallback(
    (el: HTMLInputElement | null) => {
      if (!el) return;
      urlFieldRef.current = el;
      if (el !== document.activeElement) setDownloaderUrlFocused(false);
      return () => {
        if (urlFieldRef.current === el) urlFieldRef.current = null;
        if (useRuforgeStore.getState().isFocused) handleUrlBlur();
      };
    },
    [setDownloaderUrlFocused, handleUrlBlur],
  );

  const applyClipboardOffer = useCallback(() => {
    if (clipboardOfferUrl) applyPastedUrl(clipboardOfferUrl);
  }, [clipboardOfferUrl, applyPastedUrl]);

  const clearUrlBubbleCopied = useCallback(() => {
    setUrlBubbleCopied(false);
    if (urlBubbleCopyResetRef.current) {
      clearTimeout(urlBubbleCopyResetRef.current);
      urlBubbleCopyResetRef.current = null;
    }
  }, []);

  const handleUrlClipCopy = useCallback(async (link: string = url) => {
    if (!link) return;
    try {
      await writeText(link);
    } catch {
      try {
        await navigator.clipboard.writeText(link);
      } catch {
        return;
      }
    }
    setUrlBubbleCopied(true);
    if (urlBubbleCopyResetRef.current) clearTimeout(urlBubbleCopyResetRef.current);
    urlBubbleCopyResetRef.current = setTimeout(() => {
      setUrlBubbleCopied(false);
      urlBubbleCopyResetRef.current = null;
    }, 2000);
  }, [url]);

  useEffect(() => {
    if (!showUrlBubble) clearUrlBubbleCopied();
  }, [showUrlBubble, clearUrlBubbleCopied]);

  const handleUrlChange = useCallback(
    (value: string) => {
      const incoming = value.trim();
      const st0 = useRuforgeStore.getState();
      const prev = st0.url.trim();
      const urlSwitched =
        incoming.startsWith("http") &&
        (!prev.startsWith("http") || !youtubeUrlsMatch(prev, incoming));
      if (
        prev.startsWith("http") &&
        incoming.startsWith("http") &&
        !youtubeUrlsMatch(prev, incoming)
      ) {
        const alreadyQueued = st0.downloadJobs.some((j) => youtubeUrlsMatch(j.url, prev));
        const dupLib = findLibraryDuplicate(prev, st0.entries);
        const skipDup = dupLib && settingsRef.current.skipDuplicatesAutomatically;
        if (!alreadyQueued && !skipDup && st0.videoInfo && !st0.metadataLoading) {
          if (storageBlocksNewDownloads) {
            void deliverUserNotification(
              { dedupeKey: "storage-full", body: STORAGE_FULL_NOTIFY, kind: "warning" },
              notify,
            );
            recordStorageFullRefusal({
              url: prev,
              title: st0.videoInfo.title,
              thumbnail: st0.videoInfo.thumbnail,
            });
          } else {
            enqueueDownloadOnly(prev, "replace", {
              approval: "held",
              enqueueSource: "heroUrlStaging",
            });
          }
        }
      }
      if (urlSwitched) {
        setVideoInfo(null);
        setMetadataError(null);
        setDownloaderMetadataLoading(true);
      } else if (!incoming.startsWith("http")) {
        setVideoInfo(null);
        setMetadataError(null);
        setDownloaderMetadataLoading(false);
      }
      setDownloaderUrl(value);
      setDownloaderUrlSourceHint(null);
      setClipboardPastedHint(false);
      setClipboardOfferUrl(null);
      if (
        !incoming.startsWith("http") ||
        (prev.startsWith("http") && !youtubeUrlsMatch(prev, incoming))
      ) {
        setPlaylistItemAudioOverrides({});
      }
    },
    [
      setDownloaderUrl,
      setDownloaderUrlSourceHint,
      setVideoInfo,
      setMetadataError,
      setDownloaderMetadataLoading,
      enqueueDownloadOnly,
      storageBlocksNewDownloads,
      notify,
      settingsRef,
      setPlaylistItemAudioOverrides,
    ],
  );

  return {
    clipboardPastedHint,
    setClipboardPastedHint,
    clipboardOfferUrl,
    setClipboardOfferUrl,
    clipboardReadGenRef,
    urlBubbleCopied,
    clearUrlBubbleCopied,
    applyClipboardYoutubeUrl,
    handleUrlFocus,
    handleUrlClick,
    handleUrlClipPaste,
    handleUrlPaste,
    handleUrlBlur,
    urlInputRef,
    applyClipboardOffer,
    handleUrlClipCopy,
    handleUrlChange,
  };
}
