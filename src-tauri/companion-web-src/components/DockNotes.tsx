import { AnimatePresence, m } from "motion/react";
import { openIntro } from "../intro";
import type { Notice } from "../queueAdd";
import { ago } from "../storage";
import { FADE_OUT, contentFade, enterUp } from "../motion";
import "./toast.css";

type Props = {
  offline: boolean;
  catalogAt: number | null;
  savedCount: number;
  notice: Notice | null;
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
      ) : null}
      <AnimatePresence initial={false}>
        {!offline && notice ? <Toast key={notice.id} notice={notice} /> : null}
      </AnimatePresence>
      {pendingSaves > 0 || failedCount > 0 ? (
        <button type="button" className="ph-offline-note ph-dl-chip" onClick={() => openIntro("storage")}>
          {pendingSaves > 0 ? `Downloading ${pendingSaves} ${pendingSaves === 1 ? "item" : "items"}` : `${failedCount} failed`}
        </button>
      ) : null}
      {error ? <p className="ph-dock-error" role="alert">{error}</p> : null}
    </>
  );
}

/** Spotify's white toast over the mini player, with its one follow-up action on the right. */
function Toast({ notice }: { notice: Notice }) {
  const { action } = notice;
  return (
    <m.div
      className="ph-toast"
      role="status"
      {...enterUp}
      transition={contentFade()}
      exit={{ opacity: 0, y: 8, transition: FADE_OUT }}
    >
      <span className="ph-toast-text">{notice.text}</span>
      {action ? (
        <button type="button" className="ph-toast-act" onClick={action.run}>
          {action.label}
        </button>
      ) : null}
    </m.div>
  );
}
