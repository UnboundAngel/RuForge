import { FallbackImg } from "@/components/ui/FallbackImg";
import type { WelcomeDownload } from "./useWelcomeDownload";
import { InkSwatches, Quest, type QuestState } from "./WelcomeQuests";

export type WelcomeRoute = "play" | "library" | "browse";

function RouteButton({ label, route, chosen, disabled, primary, onPick }: {
  label: string;
  route: WelcomeRoute;
  chosen: WelcomeRoute | null;
  disabled?: boolean;
  primary?: boolean;
  onPick: (route: WelcomeRoute) => void;
}) {
  return (
    <span className="rf-welcome-route" data-on={chosen === route || undefined}>
      <button
        type="button"
        className={`rf-welcome-btn ${primary ? "rf-welcome-btn--primary" : "rf-welcome-btn--second"}`}
        disabled={disabled}
        onClick={() => onPick(route)}
      >
        {label}
      </button>
      {/* The pen's underline under the route taken, drawn in the ink the user just picked. */}
      <svg className="rf-welcome-underline" viewBox="0 0 120 12" preserveAspectRatio="none" aria-hidden>
        <path d="M3 7 C 22 2 40 11 62 6 S 100 3 117 7" pathLength={1} />
      </svg>
    </span>
  );
}

/** The download itself is the headline: its frame gets inked off, its title takes the heading. */
function FirstItem({ dl }: { dl: Pick<WelcomeDownload, "title" | "thumbnail"> }) {
  return (
    <div className="rf-welcome-first-item">
      <div className="rf-welcome-thumb">
        <FallbackImg src={dl.thumbnail} fallback={<div className="rf-welcome-thumb-blank" />} />
        <svg className="rf-welcome-flourish" viewBox="0 8 42 36" aria-hidden>
          <path d="M5 28 L16 39 L36 13" pathLength={1} />
        </svg>
      </div>
      <div className="min-w-0">
        <h3 className="rf-welcome-first-title" data-tooltip={dl.title ?? undefined}>
          {dl.title ?? "Your first download"}
        </h3>
      </div>
    </div>
  );
}

/**
 * Stop 3: the first download landed, or was skipped. With a download, an inked check is the only
 * celebration; without one there is nothing to celebrate or play, so the stop is just the ink and a
 * way to go find a video. The route taken gets underlined before the welcome slides away.
 */
export function WelcomeFirstOneIn({ state, dl, downloaded, route, onRoute }: {
  state: QuestState;
  dl: Pick<WelcomeDownload, "title" | "thumbnail" | "filePath">;
  downloaded: boolean;
  route: WelcomeRoute | null;
  onRoute: (route: WelcomeRoute) => void;
}) {
  return (
    <Quest index={2} state={state} wide>
      {downloaded ? <FirstItem dl={dl} /> : null}
      <p>{downloaded ? "Pick an ink, it colors the whole app" : "No download yet. Pick an ink, it colors the whole app"}</p>
      <div className="rf-welcome-row">
        <InkSwatches />
      </div>
      <div className="rf-welcome-row rf-welcome-row--routes">
        {downloaded ? (
          <RouteButton label="Play it" route="play" chosen={route} disabled={!dl.filePath} primary onPick={onRoute} />
        ) : (
          <RouteButton label="Find a video" route="browse" chosen={route} primary onPick={onRoute} />
        )}
        <RouteButton label="Open library" route="library" chosen={route} onPick={onRoute} />
      </div>
    </Quest>
  );
}
