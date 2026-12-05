import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { achievementTier, RANK_NAME, type AchievementTier } from "../achievements/achievementCatalog";
import { useAchievements, type FamilyProgress } from "../achievements/useAchievements";
import { AchievementCard, AchievementEmblem } from "../achievements/AchievementFace";
import { Tilt, TiltChrome } from "../achievements/page/Tilt";
import { BaubleIcon } from "./bannerIcons";
import { PeekReactions } from "./PeekReactions";
import { PresentWrap } from "./PresentWrap";
import "./achievementsBanner.css";

// The warmest ranks in the set, so the hand matches the Christmas reds: shadow's pink dots, molten, legendary.
// Each card overlaps the one on its left from above, so every title stays readable.
const HAND = [
  { id: "data:2tb", w: 92, x: -6, y: 24, angle: -12, z: "z-[1]" },
  { id: "data:1tb", w: 108, x: 86, y: 0, angle: 0, z: "z-[2]" },
  { id: "streak:100", w: 92, x: 186, y: 24, angle: 12, z: "z-[3]" },
] as const;

const EMBLEMS = [
  { id: "playlists:50", size: 44, x: -34, y: 160, angle: -8 },
  { id: "downloads:5000", size: 36, x: 270, y: 166, angle: 10 },
] as const;

const tierOf = (id: string) => achievementTier(id) as AchievementTier;

const Strong = ({ children }: { children: ReactNode }) => <span className="font-semibold text-white">{children}</span>;

/** The family closest to its first tier, worded as what is left: "40 downloads". */
function closestFirst(families: FamilyProgress[]): string | null {
  const fam = families.filter((f) => f.next).sort((a, b) => b.progress - a.progress)[0];
  return fam?.next ? fam.def.unit(Math.max(1, fam.next.threshold - fam.value)) : null;
}

/** Speaks to what this user has already earned, since the first stats pass collects tiers silently. */
function BannerLine() {
  const { state } = useAchievements();
  if (state?.collected) {
    return (
      <>
        Badges for the stuff you already do. You've got{" "}
        <Strong>
          {state.collected} of {state.total}
        </Strong>{" "}
        just from using RuForge, flip one over, I left you a note on the back.
      </>
    );
  }
  const first = state ? closestFirst(state.families) : null;
  return (
    <>
      Badges for the stuff you already do, like downloading, listening and keeping a streak going.{" "}
      {first ? (
        <>
          You're <Strong>{first}</Strong> away from your first one.
        </>
      ) : (
        "Flip one over once you get it, I left you a note on the back."
      )}
    </>
  );
}

type Props = {
  onOpen: () => void;
  /** Set while the banner should still be wrapped as a present; called once it is opened. */
  onUnwrap?: () => void;
};

/** The Christmas release's headline: Achievements as a full-width banner with the real cards fanned out on it. */
export function AchievementsBanner({ onOpen, onUnwrap }: Props) {
  return (
    <section className="rf-wn-banner relative isolate flex flex-col overflow-hidden rounded-[16px] sm:h-[236px] sm:flex-row">
      <span className="rf-wn-banner-rays pointer-events-none absolute inset-0" aria-hidden />
      <div className="relative z-[4] flex min-w-0 flex-1 flex-col px-6 pb-4 pt-5">
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#ffb3c6]">
          <BaubleIcon size={12} strokeWidth={2.2} />
          New for Christmas
        </p>
        <h3 className="mt-1 font-[Georgia,'Times_New_Roman',serif] text-[2.15rem] leading-none tracking-[-0.02em] text-white">
          Achievements
        </h3>
        <p className="mt-3 max-w-[310px] text-[13px] leading-relaxed text-[#f6d5dd]/80">
          <BannerLine />
        </p>
        <div className="mt-auto flex items-center gap-3 pt-3">
          <button
            type="button"
            onClick={onOpen}
            className="rf-wn-banner-cta group inline-flex items-center gap-1.5 rounded-[var(--radius-input)] px-3.5 py-1.5 text-[11.5px] font-bold text-[#4a0716] transition-[filter,transform] hover:brightness-105 active:scale-[0.98]"
          >
            Take a look
            <ArrowRight size={13} strokeWidth={2.5} className="transition-transform group-hover:translate-x-0.5" />
          </button>
          <PeekReactions peek="achievements" inline />
        </div>
      </div>
      <div className="relative mx-auto h-[214px] w-[284px] shrink-0 sm:mr-12 sm:mt-5 sm:h-auto" aria-hidden>
        <span className="rf-wn-banner-glow pointer-events-none absolute left-1/2 top-[44%] h-[200px] w-[300px] -translate-x-1/2 -translate-y-1/2" />
        {HAND.map(({ id, w, x, y, angle, z }) => (
          <div
            key={id}
            className={`rf-wn-banner-card absolute left-0 top-0 ${z}`}
            style={{ transform: `translate(${x}px, ${y}px) rotate(${angle}deg)` }}
          >
            <Tilt>
              <AchievementCard tier={tierOf(id)} width={w} reachedAt={0} sub={RANK_NAME[tierOf(id).rank]} hover overlay={<TiltChrome />} />
            </Tilt>
          </div>
        ))}
        {EMBLEMS.map(({ id, size, x, y, angle }) => (
          <div
            key={id}
            className="rf-wn-banner-card pointer-events-none absolute left-0 top-0 z-[4]"
            style={{ transform: `translate(${x}px, ${y}px) rotate(${angle}deg)` }}
          >
            <AchievementEmblem tier={tierOf(id)} size={size} locked={false} />
          </div>
        ))}
      </div>
      {onUnwrap ? <PresentWrap onOpened={onUnwrap} /> : null}
    </section>
  );
}
