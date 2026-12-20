import { useCallback, useEffect, useRef, useState } from "react";
import { useYtdlpUpdate } from "../../../hooks/useYtdlpUpdate";

export function useYtdlpUpdateStrip() {
  const [ytdlpUpdateDismissed, setYtdlpUpdateDismissed] = useState(false);
  const {
    status: ytdlpUpdateStatus,
    loading: ytdlpUpdateLoading,
    updating: ytdlpUpdating,
    percent: ytdlpUpdatePercent,
    invokeError: ytdlpUpdateInvokeError,
    downloadUpdate: downloadYtdlpUpdate,
  } = useYtdlpUpdate();
  const [ytdlpUpdateJustFinished, setYtdlpUpdateJustFinished] = useState(false);
  const ytdlpFinishedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (ytdlpFinishedTimerRef.current) clearTimeout(ytdlpFinishedTimerRef.current);
    },
    [],
  );
  const downloadYtdlpUpdateNow = useCallback(async () => {
    const result = await downloadYtdlpUpdate();
    if (!result.ok) return;
    setYtdlpUpdateJustFinished(true);
    if (ytdlpFinishedTimerRef.current) clearTimeout(ytdlpFinishedTimerRef.current);
    ytdlpFinishedTimerRef.current = setTimeout(() => setYtdlpUpdateJustFinished(false), 1600);
  }, [downloadYtdlpUpdate]);
  const showYtdlpStrip = Boolean(
    !ytdlpUpdateDismissed &&
      !ytdlpUpdateLoading &&
      ytdlpUpdateStatus &&
      (ytdlpUpdateStatus.updateAvailable ||
        ytdlpUpdating ||
        ytdlpUpdateJustFinished ||
        Boolean(ytdlpUpdateInvokeError)),
  );
  const dismissYtdlpUpdateBanner = useCallback(() => {
    setYtdlpUpdateDismissed(true);
  }, []);

  return {
    showYtdlpStrip,
    ytdlpUpdateStatus,
    ytdlpUpdateLoading,
    ytdlpUpdating,
    ytdlpUpdatePercent,
    ytdlpUpdateInvokeError,
    dismissYtdlpUpdateBanner,
    downloadYtdlpUpdateNow,
    ytdlpUpdateJustFinished,
  };
}
