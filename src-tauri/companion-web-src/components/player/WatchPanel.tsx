import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { Art } from "../Cards";
import { FADE_OUT, PRESS_SPRING, pageTransition, staggerDelay } from "../../motion";
import { SpeedMenu } from "../SpeedMenu";
import { SaveButton } from "../SaveButton";
import { Repeat1, RfIcon } from "../icons";
import { addedAgo } from "../../library";
import { initialUnlessSeen } from "../useSeenOnce";
import { fmtDuration, type CompanionItem, type SponsorSegment } from "../../types";

type UpNextFilter = "all" | "artist" | "short" | "long";
const SHORT_SECS = 300;

type Props = {
  item: CompanionItem | null;
  infoSeen: boolean;
  context: string;
  error: string | null;
  speed: number;
  speeds: readonly number[];
  loop: boolean;
  sbEnabled: boolean;
  sbSegments: SponsorSegment[];
  upNext: CompanionItem[];
  onSpeed: (s: number) => void;
  onLoop: (on: boolean) => void;
  onSbEnabled: (on: boolean) => void;
  onPlayQueued: (item: CompanionItem) => void;
};

export function WatchPanel({ item, infoSeen, context, error, speed, speeds, loop, sbEnabled, sbSegments, upNext, onSpeed, onLoop, onSbEnabled, onPlayQueued }: Props) {
  const [filter, setFilter] = useState<UpNextFilter>("all");
  useEffect(() => setFilter("all"), [item?.id]);

  const meta = item ? [item.artist, addedAgo(item.addedAt ?? undefined)].filter(Boolean).join(" · ") : "";

  const filters = useMemo(() => {
    const out: { id: UpNextFilter; label: string }[] = [{ id: "all", label: "All" }];
    if (item?.artist && upNext.some((n) => n.artist === item.artist)) out.push({ id: "artist", label: `From ${item.artist}` });
    if (upNext.some((n) => (n.durationSecs ?? 0) > 0 && (n.durationSecs ?? 0) < SHORT_SECS)) out.push({ id: "short", label: "Under 5 min" });
    if (upNext.some((n) => (n.durationSecs ?? 0) >= SHORT_SECS)) out.push({ id: "long", label: "Longer" });
    return out;
  }, [item, upNext]);
  const shownNext = useMemo(() => {
    if (filter === "artist") return upNext.filter((n) => n.artist === item?.artist);
    if (filter === "short") return upNext.filter((n) => (n.durationSecs ?? 0) > 0 && (n.durationSecs ?? 0) < SHORT_SECS);
    if (filter === "long") return upNext.filter((n) => (n.durationSecs ?? 0) >= SHORT_SECS);
    return upNext;
  }, [filter, upNext, item]);

  return (
    <div className="ph-watch">
      <m.div
        key={item?.id ?? "none"}
        className="ph-watch-info"
        initial={initialUnlessSeen(infoSeen, { opacity: 0, y: 6 })}
        animate={{ opacity: 1, y: 0 }}
        transition={pageTransition}
      >
        <h2 className="ph-watch-title">{item?.title ?? ""}</h2>
        {meta ? <p className="ph-watch-meta">{meta}</p> : null}
      </m.div>

      {error ? <p className="ph-player-error" role="alert">{error}</p> : null}

      <div className="ph-watch-actions">
        <SpeedMenu speed={speed} speeds={speeds} grow="down" onSpeed={onSpeed} />
        <button
          type="button"
          className={`ph-util${loop ? " ph-util--on" : ""}`}
          onClick={() => onLoop(!loop)}
          aria-pressed={loop}
        >
          {loop ? <Repeat1 size={16} /> : <RfIcon name="loop" size={16} />}
          <span className="ph-cap">Loop</span>
        </button>
        {item ? <SaveButton item={item} size={20} /> : null}
        {sbSegments.length > 0 ? (
          <button
            type="button"
            className={`ph-util${sbEnabled ? " ph-util--on" : ""}`}
            onClick={() => onSbEnabled(!sbEnabled)}
            aria-pressed={sbEnabled}
          >
            <span className="ph-cap">Skip sponsors</span>
          </button>
        ) : null}
      </div>

      <div className="ph-watch-pills" role="tablist" aria-label={`Up next from ${context}`}>
        {filters.map((f) => (
          <m.button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={filter === f.id}
            className={`ph-watch-pill${filter === f.id ? " ph-watch-pill--on" : ""}`}
            onClick={() => setFilter(f.id)}
            whileTap={{ scale: 0.94 }}
            transition={PRESS_SPRING}
          >
            {f.label}
          </m.button>
        ))}
      </div>
      {shownNext.length === 0 ? (
        <p className="ph-empty">{upNext.length === 0 ? "Nothing queued after this one." : "Nothing matches that filter."}</p>
      ) : (
        <div className="ph-watch-list">
          <AnimatePresence mode="popLayout" initial={false}>
            {shownNext.map((next, i) => (
              <m.button
                key={next.id}
                type="button"
                className="ph-upnext"
                onClick={() => onPlayQueued(next)}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0, transition: { ...pageTransition, delay: staggerDelay(i) } }}
                exit={{ opacity: 0, transition: FADE_OUT }}
                whileTap={{ scale: 0.985 }}
              >
                <span className="ph-upnext-thumb">
                  <Art item={next} className="ph-fill-art" iconSize={32} />
                  {next.durationSecs ? <span className="ph-vcard-time">{fmtDuration(next.durationSecs)}</span> : null}
                </span>
                <span className="ph-upnext-text">
                  <span className="ph-upnext-title">{next.title}</span>
                  <span className="ph-upnext-meta">
                    {[next.artist, addedAgo(next.addedAt ?? undefined)].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </m.button>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
