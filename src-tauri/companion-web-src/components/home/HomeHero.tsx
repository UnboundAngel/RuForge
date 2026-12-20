import { Art } from "../Cards";
import { MarqueeText } from "../MarqueeText";
import { PlayPauseMorphIcon, Volume2 } from "../icons";
import { isVideo } from "../../library";
import type { CompanionItem } from "../../types";

type Props = { item: CompanionItem; label: string; playing: boolean | null; onPlay: () => void };

function SpotText({ item, label, playing, onPlay }: Props) {
  const verb = playing ? "Pause" : "Play";
  return (
    <div className="ph-spot-text">
      <span className="ph-spot-label">
        {playing ? <Volume2 size={14} strokeWidth={2.5} aria-hidden /> : null}
        {playing === null ? label : playing ? "Playing now" : "Paused"}
      </span>
      <MarqueeText text={item.title} className="ph-spot-title" />
      {item.artist ? <MarqueeText text={item.artist} className="ph-spot-artist" hover /> : null}
      <button type="button" className="ph-spot-play" onClick={onPlay} aria-label={`${verb} ${item.title}`}>
        <PlayPauseMorphIcon playing={!!playing} size={22} />
      </button>
    </div>
  );
}

/**
 * The one thing most likely wanted next. A song is a record sleeve with its vinyl half out, spinning while it plays;
 * a video keeps its 16:9 frame, since a square sleeve would crop it badly.
 * `playing` is null when the hero is not the loaded track, so its button starts it instead of toggling.
 */
export function HomeHero(props: Props) {
  const { item, label, playing, onPlay } = props;
  const video = isVideo(item);
  const cls = `ph-spot${video ? " ph-spot--video" : ""}${playing !== null ? " ph-spot--loaded" : ""}${playing ? " ph-spot--on" : ""}`;
  return (
    <section className={cls} aria-label={label}>
      <button type="button" className="ph-spot-sleeve" onClick={onPlay} aria-label={`${playing ? "Pause" : "Play"} ${item.title}`}>
        {video ? null : (
          <span className="ph-spot-disc" aria-hidden>
            <span className="ph-spot-vinyl" />
          </span>
        )}
        <Art item={item} className="ph-spot-art" iconSize={40} size={640} />
      </button>
      <SpotText {...props} />
    </section>
  );
}
