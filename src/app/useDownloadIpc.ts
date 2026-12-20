import { useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { touchDownloadJobWatchdog } from "@/downloadJobWatchdog";
import type { DownloadJobFinishedPayload } from "@/downloadQueue";
import { showTip } from "@/components/tips/tipStore";
import {
  JS_RUNTIME_MISSING_PREFIX,
  normalizeProgressPayload,
  type ProgressPayload,
} from "@/types";
import {
  installDenoAndRetry,
  isDenoInstalling,
  rememberJsRuntimeFailure,
} from "@/lib/denoInstallFlow";

export function useDownloadIpc() {
  const applyDownloadProgress = useRuforgeStore((s) => s.applyDownloadProgress);
  const onDownloadJobFinished = useRuforgeStore((s) => s.onDownloadJobFinished);
  const onDownloadJobPaused = useRuforgeStore((s) => s.onDownloadJobPaused);
  const retryDownloadJob = useRuforgeStore((s) => s.retryDownloadJob);
  /** Prevents re-prompting if multiple jobs fail before the user responds. */
  const jsRuntimePromptedRef = useRef(false);

  const downloadIpcHandlersRef = useRef({
    applyDownloadProgress,
    onDownloadJobFinished,
    onDownloadJobPaused,
    retryDownloadJob,
  });
  downloadIpcHandlersRef.current = {
    applyDownloadProgress,
    onDownloadJobFinished,
    onDownloadJobPaused,
    retryDownloadJob,
  };

  // Register once for the app lifetime (stable refs — avoids duplicate listeners on dep churn).
  useEffect(() => {
    const unsubs: Array<() => void> = [];
    let disposed = false;

    const register = async () => {
      const uProgress = await listen<ProgressPayload & { job_id?: string }>(
        "download-progress",
        (event) => {
          const normalized = normalizeProgressPayload(event.payload);
          if (!normalized) return;
          downloadIpcHandlersRef.current.applyDownloadProgress(normalized);
        },
      );
      if (disposed) {
        uProgress();
        return;
      }
      unsubs.push(uProgress);

      const uFinished = await listen<
        DownloadJobFinishedPayload & { job_id?: string }
      >("download-job-finished", (event) => {
        const raw = event.payload;
        const jobId = raw.jobId ?? raw.job_id;
        if (!jobId) return;
        downloadIpcHandlersRef.current.onDownloadJobFinished({
          jobId,
          url: raw.url,
          success: raw.success,
          error: raw.error,
          timedOut: raw.timedOut,
          outputPath: raw.outputPath,
        });

        if (
          !raw.success &&
          typeof raw.error === "string" &&
          raw.error.startsWith(JS_RUNTIME_MISSING_PREFIX)
        ) {
          rememberJsRuntimeFailure(jobId);

          if (!jsRuntimePromptedRef.current && !isDenoInstalling()) {
            jsRuntimePromptedRef.current = true;
            showTip({
              id: "deno-offer",
              message:
                "That download needs Deno, a small helper YouTube now asks for. About 100 MB, kept inside RuForge, nothing installed system-wide.",
              emphasis: "Deno",
              action: {
                label: "Install",
                run: () =>
                  void installDenoAndRetry().then((ok) => {
                    if (!ok) jsRuntimePromptedRef.current = false;
                  }),
              },
              dismissLabel: "Later",
              anchor: "downloads",
            });
          }
        }
      });
      if (disposed) {
        uFinished();
        return;
      }
      unsubs.push(uFinished);

      const uPaused = await listen<string>("download-job-paused", (event) => {
        downloadIpcHandlersRef.current.onDownloadJobPaused(event.payload);
      });
      if (disposed) {
        uPaused();
        return;
      }
      unsubs.push(uPaused);

      const uHeartbeat = await listen<string>("download-job-heartbeat", (event) => {
        const job = useRuforgeStore.getState().downloadJobs.find((j) => j.id === event.payload);
        if (job?.status === "downloading") touchDownloadJobWatchdog(event.payload);
      });
      if (disposed) {
        uHeartbeat();
        return;
      }
      unsubs.push(uHeartbeat);
    };

    void (async () => {
      await register();
      if (disposed) return;
      try {
        await invoke<number>("stop_all_active_download_jobs");
      } catch (e) {
        console.error("[RuForge] stop_all_active_download_jobs failed", e);
      }
      if (disposed) return;
      // Only music playlist songs come back as auto; everything else waits for the user.
      const s = useRuforgeStore.getState();
      if (s.downloadJobs.some((j) => j.status === "queued" && j.approval === "auto")) s.pumpDownloadQueue();
    })();
    return () => {
      disposed = true;
      for (const u of unsubs) u();
    };
  }, []);
}
