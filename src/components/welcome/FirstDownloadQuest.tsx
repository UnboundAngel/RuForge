import { useEffect, useRef, useState } from "react";
import { SideQuest } from "./WelcomeSideQuest";
import type { WelcomeDownload } from "./useWelcomeDownload";
import { parseWelcomeLink } from "./welcomeDownloadPhase";

/** A download still running this long collapses the welcome into the corner card. */
const SLOW_DOWNLOAD_MS = 10_000;

const FAILED_COPY = "That one didn't download. Try another, or update the tools";

function progressBody(dl: WelcomeDownload, toolsReady: boolean): string {
  if (dl.phase === "waiting-tools") return toolsReady ? "Starting it now" : "Tools first, then this one";
  if (dl.phase === "done") return "It's in";
  return `Downloading${dl.title ? ` ${dl.title}` : ""}, ${dl.percent}%`;
}

type Props = {
  dl: WelcomeDownload;
  toolsReady: boolean;
  onBrowse: () => void;
  onSkip: () => void;
  onSlow: () => void;
  onUpdateTools: () => void;
};

/** Stop 2's body: one line of copy and the controls. The caller places it inside the open quest panel. */
export function FirstDownloadQuest({ dl, toolsReady, onBrowse, onSkip, onSlow, onUpdateTools }: Props) {
  const [text, setText] = useState("");
  const [audio, setAudio] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onSlowRef = useRef(onSlow);
  onSlowRef.current = onSlow;

  // Waiting on the tools is not a slow download: the tools leg is on screen and "Keep browsing" is there.
  const running = dl.phase === "downloading";
  useEffect(() => {
    if (!running) return;
    const t = window.setTimeout(() => onSlowRef.current(), SLOW_DOWNLOAD_MS);
    return () => window.clearTimeout(t);
  }, [running]);

  const submit = () => {
    const link = parseWelcomeLink(text);
    if (link.ok) dl.start(link.url, audio);
    else setError(link.error);
  };

  if (dl.phase === "failed") {
    return (
      <>
        <p data-error="">{FAILED_COPY}</p>
        <div className="rf-welcome-row">
          <button type="button" className="rf-welcome-btn rf-welcome-btn--primary" onClick={dl.reset}>
            Try another link
          </button>
          <button type="button" className="rf-welcome-btn rf-welcome-btn--second" onClick={onUpdateTools}>
            Update tools
          </button>
          <button type="button" className="rf-welcome-btn rf-welcome-btn--quiet ml-auto" onClick={onSkip}>
            Skip
          </button>
        </div>
      </>
    );
  }

  if (dl.phase !== "idle") {
    return (
      <>
        <p>{progressBody(dl, toolsReady)}</p>
        {dl.phase === "done" ? null : (
          <div className="rf-welcome-row">
            <button type="button" className="rf-welcome-btn rf-welcome-btn--quiet" onClick={onBrowse}>
              Keep browsing
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <>
      <p data-error={error ? "" : undefined}>{error ?? "Try it on any YouTube link"}</p>
      <form
        className="rf-welcome-row"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input
          className="rf-welcome-link"
          placeholder="youtube.com/watch?v=..."
          value={text}
          spellCheck={false}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
        />
        <button type="submit" className="rf-welcome-btn rf-welcome-btn--primary" disabled={!text.trim()}>
          Download
        </button>
      </form>
      <div className="rf-welcome-row !mt-2.5">
        <button type="button" className="rf-welcome-btn rf-welcome-btn--quiet" onClick={onSkip}>
          Skip
        </button>
        <SideQuest label="Audio only" tooltip="Side quest: it lands in Music" checked={audio} onChange={setAudio} />
      </div>
    </>
  );
}
