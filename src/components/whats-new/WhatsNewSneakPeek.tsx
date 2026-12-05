import bannerStreak from "@/assets/whats-new/peek/banner-streak.webp";
import cardListen from "@/assets/whats-new/peek/card-listen.webp";
import emblemDownloads from "@/assets/whats-new/peek/emblem-downloads.webp";
import emblemPlaylists from "@/assets/whats-new/peek/emblem-playlists.webp";
import { PeekReactions } from "./PeekReactions";
import { PresentWrap } from "./PresentWrap";
import "./whatsNewStage.css";

// The card holds the spotlight; emblems tuck against its left edge like a hand of collectibles.
// The right strip stays clear for the reaction pill.
const PIECES = [
  { src: emblemPlaylists, w: 42, x: 8, y: 6, angle: -10, round: "rounded-full", z: "z-[2]" },
  { src: emblemDownloads, w: 50, x: -4, y: 56, angle: -12, round: "rounded-full", z: "z-[2]" },
  { src: cardListen, w: 80, x: 46, y: 6, angle: 5, round: "rounded-[9px]", z: "z-[1]" },
];

/** Achievements have not shipped: a portrait stage in their own art language with the real built pieces on it. */
export function AchievementsStage({
  kicker = "Coming soon",
  onUnwrap,
}: {
  kicker?: string;
  /** Set while the stage should still be wrapped as a present; called once it is opened. */
  onUnwrap?: () => void;
}) {
  return (
    <section
      className="rf-wn-stage relative isolate flex h-[252px] w-full shrink-0 flex-col overflow-hidden rounded-[14px] px-[18px] pt-4 sm:h-full sm:w-[232px]"
      data-tooltip="Badges for your downloads, streaks, playlists and more"
    >
      <span className="rf-wn-stage-rays pointer-events-none absolute inset-0" aria-hidden />
      <p className="relative text-[10px] font-bold uppercase tracking-[0.18em] text-white/55">{kicker}</p>
      <h3 className="relative mt-0.5 font-[Georgia,'Times_New_Roman',serif] text-[1.45rem] leading-tight tracking-[-0.02em] text-white">
        Achievements
      </h3>
      <img
        src={bannerStreak}
        alt=""
        draggable={false}
        decoding="async"
        className="rf-wn-stage-piece relative mt-3 w-full select-none rounded-full"
      />
      <div className="pointer-events-none relative mx-auto mt-auto h-[122px] w-[196px] shrink-0 select-none" aria-hidden>
        {PIECES.map(({ src, w, x, y, angle, round, z }) => (
          <img
            key={src}
            src={src}
            alt=""
            draggable={false}
            decoding="async"
            className={`rf-wn-stage-piece absolute left-0 top-0 max-w-none ${round} ${z}`}
            style={{ width: w, transform: `translate(${x}px, ${y}px) rotate(${angle}deg)` }}
          />
        ))}
      </div>
      <PeekReactions peek="achievements" />
      {onUnwrap ? <PresentWrap onOpened={onUnwrap} /> : null}
    </section>
  );
}
