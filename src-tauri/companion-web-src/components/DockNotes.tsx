import { openIntro } from "../intro";
import { ago } from "../storage";

type Props = {
  offline: boolean;
  catalogAt: number | null;
  savedCount: number;
  notice: string | null;
  pendingSaves: number;
  failedCount: number;
  error: string | null;
};

/** Status lines that stack above the mini player and tab bar. */
export function DockNotes({ offline, catalogAt, savedCount, notice, pendingSaves, failedCount, error }: Props) {
  return (
    <>
      {offline ? (
        <button type="button" className="ph-offline-note" onClick={() => openIntro("offline")}>
          Offline. {catalogAt ? `Library from ${ago(catalogAt)}. ` : ""}
          {savedCount} saved.
        </button>
      ) : notice ? (
        <p className="ph-offline-note" role="status">{notice}</p>
      ) : null}
      {pendingSaves > 0 || failedCount > 0 ? (
        <button type="button" className="ph-offline-note ph-dl-chip" onClick={() => openIntro("storage")}>
          {pendingSaves > 0 ? `Downloading ${pendingSaves} ${pendingSaves === 1 ? "item" : "items"}` : `${failedCount} failed`}
        </button>
      ) : null}
      {error ? <p className="ph-dock-error" role="alert">{error}</p> : null}
    </>
  );
}
