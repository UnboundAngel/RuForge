import type { DuplicateDownloadChoice } from "./components/DuplicateDownloadDialog";
import { clearPlaybackStateForDeletedPaths } from "./cleanupCandidates";
import { deleteMediaAtPath } from "./deleteMedia";
import { findLibraryDuplicate } from "./duplicateDownload";
import { deleteMediaErrorNotice } from "./lib/deleteMediaErrorNotice";
import { forgetLoudnessProfiles } from "./playback/loudness/loudnessProfiles";
import { releasePlaybackBeforeDelete } from "./releasePlaybackBeforeDelete";
import { useRuforgeStore } from "./store/ruforgeStore";

/** Remove the library row matched by URL when the user chose Replace. */
export async function deleteLibraryFileForReplace(path: string): Promise<void> {
  await releasePlaybackBeforeDelete([path]);
  await deleteMediaAtPath(path);
  clearPlaybackStateForDeletedPaths([path]);
  forgetLoudnessProfiles([path]);
  await useRuforgeStore.getState().fetchEntries({ manageLoadingStart: false });
  void useRuforgeStore.getState().refreshStorageStats();
}

export async function applyReplaceBeforeDownload(
  targetUrl: string,
  choice: DuplicateDownloadChoice,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (choice !== "replace") {
    return { ok: true };
  }
  const dup = findLibraryDuplicate(
    targetUrl,
    useRuforgeStore.getState().entries,
  );
  if (!dup) {
    return { ok: true };
  }
  try {
    await deleteLibraryFileForReplace(dup.file.path);
    return { ok: true };
  } catch (e) {
    const notice = deleteMediaErrorNotice(e, "existing file");
    return {
      ok: false,
      reason:
        notice.type === "warning"
          ? notice.message
          : "Could not remove the existing file before replacing.",
    };
  }
}
