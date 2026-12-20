import { downloadFailureNotice, type DownloadFailureNotice } from "../../lib/downloadFailureReason";
import { downloadYoutubeAuth, signInAndRetryDownloads } from "../../lib/downloadSignIn";
import { failureNoticeAction, stripFailurePrefix } from "../../lib/toolsInstallFlow";
import { deliverUserNotification } from "../../systemNotify";
import { JS_RUNTIME_MISSING_PREFIX, TOOLS_MISSING_PREFIX } from "../../types";
import type { RuforgeNotificationAction, RuforgeStore } from "../ruforgeStoreTypes";

/**
 * A failed playlist fails one video at a time; while its toast is on its way or still up, later
 * ones of the same reason join it. `toastId` is null until the toast shows.
 */
type FailureGroup = { key: string; toastId: number | null; jobIds: string[]; notice: DownloadFailureNotice };
let group: FailureGroup | null = null;

function retryJobs(get: () => RuforgeStore, jobIds: readonly string[]): void {
  for (const id of jobIds) get().retryDownloadJob(id);
}

function toastAction(get: () => RuforgeStore, notice: DownloadFailureNotice, jobIds: string[]): RuforgeNotificationAction | undefined {
  if (notice.action === "sign-in") {
    return { label: "Sign in", run: () => signInAndRetryDownloads(() => retryJobs(get, jobIds)) };
  }
  if (notice.action === "retry") return { label: "Retry", run: () => retryJobs(get, jobIds) };
  return undefined;
}

function joinGroup(get: () => RuforgeStore, key: string, jobId: string): boolean {
  if (!group || group.key !== key) return false;
  const { toastId } = group;
  if (toastId !== null && !get().notifications.some((n) => n.id === toastId)) return false;
  group.jobIds.push(jobId);
  if (toastId !== null) get().updateNotification(toastId, group.notice.many(group.jobIds.length));
  return true;
}

/** Returns the action the toast offered, so the bell row can offer the same. */
export function notifyDownloadFailed(
  get: () => RuforgeStore,
  jobId: string,
  rawError: string,
): DownloadFailureNotice["action"] {
  // Missing Deno or tools have their own install actions and copy.
  if (rawError.startsWith(JS_RUNTIME_MISSING_PREFIX) || rawError.startsWith(TOOLS_MISSING_PREFIX)) {
    const line = stripFailurePrefix(rawError).split("\n")[0].replace(/^Download failed:\s*/i, "");
    void deliverUserNotification(
      {
        dedupeKey: `download-failed:${jobId}`,
        body: `Failed: ${line}`,
        kind: "error",
        action: failureNoticeAction(rawError, () => get().retryDownloadJob(jobId)),
      },
      (message, type, action) => get().notify(message, type, action),
    );
    return null;
  }
  const notice = downloadFailureNotice(rawError, downloadYoutubeAuth(get()));
  const key = `${notice.action}:${notice.message}`;
  if (joinGroup(get, key, jobId)) return notice.action;
  const mine: FailureGroup = { key, toastId: null, jobIds: [jobId], notice };
  group = mine;
  void deliverUserNotification(
    // Keyed by reason so a playlist failing in the background raises one island notice, not one per video.
    { dedupeKey: `download-failed:${key}`, body: notice.message, kind: "error", action: toastAction(get, notice, mine.jobIds) },
    (message, type, action) => {
      const n = mine.jobIds.length;
      mine.toastId = get().notify(n > 1 ? notice.many(n) : message, type, action);
    },
  ).then(() => {
    // Went to the island, or was muted or deduped: no toast for later failures to join.
    if (mine.toastId === null && group === mine) group = null;
  });
  return notice.action;
}
