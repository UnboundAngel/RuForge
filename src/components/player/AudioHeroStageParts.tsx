import { Music } from "lucide-react";
import { useHeroSkin, type HeroSkin } from "./heroSkins/heroSkin";
import { SkinScene } from "./heroSkins/skinParts";
import { COVER_FACE_FRAME, SKIN_BACKDROP } from "./heroSkins/skinTables";
import { PreBlurredCover } from "./PreBlurredCover";
import { isLinuxPlatform } from "@/platformPaths";

const COVER_BLUR_BOX = "absolute -inset-[18%] h-[136%] w-[136%] max-w-none opacity-62";

export function HeroBackground({ coverSrc }: { coverSrc: string | null }) {
  const skin = useHeroSkin(false);
  if (coverSrc) {
    // Bleeds past the stage: a blur fades out at the image edge, which framed the panel.
    const cssBlur = (
      <img src={coverSrc} alt="" className={`${COVER_BLUR_BOX} object-cover blur-[64px] saturate-[1.08]`} aria-hidden />
    );
    return (
      <>
        {isLinuxPlatform() ? (
          <PreBlurredCover src={coverSrc} className={COVER_BLUR_BOX} blurPx={64} saturate={1.08} fallback={cssBlur} />
        ) : (
          cssBlur
        )}
        <div
          className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/30 to-black/55"
          aria-hidden
        />
        {SKIN_BACKDROP[skin] && (
          <div className={`absolute inset-0 ${SKIN_BACKDROP[skin]}`} aria-hidden />
        )}
        <SkinScene skin={skin} coverSrc={coverSrc} />
      </>
    );
  }
  return (
    <div
      className="absolute inset-0 bg-gradient-to-br from-stone-950 via-[#0c0a09] to-black"
      aria-hidden
    />
  );
}

export function CoverFace({
  coverSrc,
  isPaused,
  skin,
  onTogglePlay,
}: {
  coverSrc: string | null;
  isPaused: boolean;
  skin: HeroSkin;
  onTogglePlay?: () => void;
}) {
  const inner = coverSrc ? (
    <img
      src={coverSrc}
      alt=""
      className="block h-full w-full object-cover"
    />
  ) : (
    <div className="flex h-full w-full items-center justify-center bg-white/5">
      <Music
        className="w-24 h-24 text-[color:var(--accent)] opacity-35"
        strokeWidth={1}
        aria-hidden
      />
    </div>
  );

  if (onTogglePlay) {
    return (
      <button
        type="button"
        onClick={onTogglePlay}
        data-audio-hero-art
        className={`${COVER_FACE_FRAME[skin]} cursor-pointer p-0 text-left pointer-events-auto`}
        aria-label={isPaused ? "Play" : "Pause"}
      >
        {inner}
      </button>
    );
  }

  return (
    <div
      data-audio-hero-art
      className={COVER_FACE_FRAME[skin]}
    >
      {inner}
    </div>
  );
}
