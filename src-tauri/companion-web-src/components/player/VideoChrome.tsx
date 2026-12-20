import { ClockText, ScrubBar } from "../ScrubBar";
import { ChevronDown, Maximize, Minimize, Play, RfIcon, Settings } from "../icons";
import { PlayFace, playLabel } from "../BufferRing";
import { fmtDuration, type CompanionItem, type SponsorSegment } from "../../types";
import { stop } from "./stop";
import type { SettingsPage } from "./VideoMenu";

type Props = {
  item: CompanionItem | null;
  /** Controls are shown; locked hides them regardless. */
  shown: boolean;
  scrubbing: boolean;
  fullscreen: boolean;
  autoplay: boolean;
  autoplayLabel: boolean;
  menuOpen: boolean;
  paused: boolean;
  buffering: boolean;
  duration: number;
  hasPrev: boolean;
  hasNext: boolean;
  spriteCount: number;
  sbSegments: SponsorSegment[];
  steady: () => boolean;
  onClose: () => void;
  onToggleAutoplay: () => void;
  onOpenQueue: () => void;
  onMenu: (page: SettingsPage) => void;
  onPrev: () => void;
  onNext: () => void;
  onTogglePlay: () => void;
  onToggleFullscreen: () => void;
  onSeek: (t: number) => void;
  onScrubbing: (active: boolean) => void;
};

export function VideoChrome({
  item, shown, scrubbing, fullscreen, autoplay, autoplayLabel, menuOpen, paused, buffering, duration, hasPrev, hasNext,
  spriteCount, sbSegments, steady, onClose, onToggleAutoplay, onOpenQueue, onMenu, onPrev, onNext, onTogglePlay,
  onToggleFullscreen, onSeek, onScrubbing,
}: Props) {
  return (
    <div className={`ph-vchrome${shown ? " ph-vchrome--on" : ""}${scrubbing ? " ph-vchrome--scrub" : ""}`} aria-hidden={!shown}>
      <div className="ph-vchrome-top">
        {fullscreen ? (
          <div className="ph-vchrome-heading">
            <span className="ph-vchrome-title">{item?.title ?? ""}</span>
            {item?.artist ? <span className="ph-vchrome-sub">{item.artist}</span> : null}
          </div>
        ) : (
          <button type="button" className="ph-vchrome-btn" onClick={(e) => { stop(e); onClose(); }} aria-label="Close player">
            <ChevronDown size={26} strokeWidth={2.25} />
          </button>
        )}
        <div className="ph-vchrome-tools">
          <button
            type="button"
            className="ph-vchrome-btn ph-autoplay-hit"
            onClick={(e) => { stop(e); onToggleAutoplay(); }}
            role="switch"
            aria-checked={autoplay}
            aria-label="Autoplay"
          >
            <span className={`ph-autoplay${autoplay ? " ph-autoplay--on" : ""}`}>
              <span className="ph-autoplay-knob">
                {autoplay ? <Play size={11} fill="currentColor" strokeWidth={0} /> : <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden><rect x="2.5" y="1.5" width="2.5" height="9" rx="0.6" fill="currentColor" /><rect x="7" y="1.5" width="2.5" height="9" rx="0.6" fill="currentColor" /></svg>}
              </span>
            </span>
          </button>
          <button type="button" className="ph-vchrome-btn" onClick={(e) => { stop(e); onOpenQueue(); }} aria-label="Queue">
            <RfIcon name="queue" size={22} />
          </button>
          <button type="button" className="ph-vchrome-btn" onClick={(e) => { stop(e); onMenu("main"); }} aria-label="Settings" aria-haspopup="dialog">
            <Settings size={21} strokeWidth={2} />
          </button>
        </div>
      </div>
      <span className={`ph-autoplay-label${autoplayLabel && !menuOpen ? " ph-autoplay-label--on" : ""}`} aria-live="polite">
        {autoplayLabel ? `Autoplay is ${autoplay ? "on" : "off"}` : ""}
      </span>
      <div className="ph-vchrome-mid">
        <button type="button" className="ph-vchrome-btn ph-vchrome-skip" onClick={(e) => { stop(e); if (steady()) onPrev(); }} disabled={!hasPrev} aria-label="Previous">
          <RfIcon name="prev" size={26} />
        </button>
        <button type="button" className="ph-vchrome-btn ph-vchrome-play" onClick={(e) => { stop(e); onTogglePlay(); }} aria-label={playLabel({ paused, buffering })}>
          <PlayFace paused={paused} buffering={buffering} icon={30} ring={64} />
        </button>
        <button type="button" className="ph-vchrome-btn ph-vchrome-skip" onClick={(e) => { stop(e); if (steady()) onNext(); }} disabled={!hasNext} aria-label="Next">
          <RfIcon name="next" size={26} />
        </button>
      </div>
      <div className="ph-vchrome-bottom">
        <div className="ph-vchrome-row">
          <span className="ph-vchrome-time">
            <ClockText />
            <span className="ph-vchrome-total"> / {duration > 0 ? fmtDuration(duration) : "--:--"}</span>
          </span>
          <button type="button" className="ph-vchrome-btn" onClick={(e) => { stop(e); onToggleFullscreen(); }} aria-label={fullscreen ? "Exit full screen" : "Full screen"}>
            {fullscreen ? <Minimize size={18} strokeWidth={2.25} /> : <Maximize size={18} strokeWidth={2.25} />}
          </button>
        </div>
        <div className="ph-vscrub" onClick={stop}>
          <ScrubBar
            variant="video"
            duration={duration}
            activeId={item?.id ?? null}
            spriteCount={spriteCount}
            sbSegments={sbSegments}
            onSeek={onSeek}
            onScrubbing={onScrubbing}
          />
        </div>
      </div>
    </div>
  );
}
