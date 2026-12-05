import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import "../../styles/achievements.css";
import { lookFor, type AchievementTier, type FaceSize } from "./achievementCatalog";
import { paintAchievementTexture } from "./achievementTextures";
import { AchievementMark } from "./AchievementMark";

const DESIGN_WIDTH: Record<FaceSize, number> = { card: 200, banner: 360, emblem: 62 };

/** Pixels, or "fill" to take the parent's width and scale the art to it. */
type FaceWidth = number | "fill";

type FaceProps = {
  tier: AchievementTier;
  size: FaceSize;
  width: FaceWidth;
  locked?: boolean;
  /** Locked faces keep their rank art, dimmed like an undeveloped print, instead of the flat locked texture. */
  ghost?: boolean;
  hover?: boolean;
  className?: string;
  children?: ReactNode;
};

/** The painted texture, the masked mark and whatever text the size carries. Repaints when the face resizes. */
function Face({ tier, size, width, locked = false, ghost = false, hover = false, className = "", children }: FaceProps) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const look = lookFor(locked && !ghost ? null : tier.rank, size);
  const fill = width === "fill";
  const [fillEm, setFillEm] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = host.current;
    const c = canvas.current;
    if (!el || !c) return;
    let last = "";
    const paint = () => {
      const key = `${el.clientWidth}x${el.clientHeight}`;
      if (key === last) return;
      last = key;
      if (fill) setFillEm(el.clientWidth / DESIGN_WIDTH[size]);
      paintAchievementTexture(c, look, el.clientWidth, el.clientHeight);
    };
    paint();
    const ro = new ResizeObserver(paint);
    ro.observe(el);
    return () => ro.disconnect();
  }, [look, fill, size]);

  return (
    <div
      ref={host}
      data-locked={locked || undefined}
      data-ghost={(locked && ghost) || undefined}
      data-rank={locked ? undefined : tier.rank}
      className={`ach-face ach-${size} ${hover && !locked ? "ach-hover" : ""} ${className}`}
      style={fill ? { width: "100%", fontSize: fillEm ?? undefined } : { width, fontSize: width / DESIGN_WIDTH[size] }}
    >
      <canvas ref={canvas} className="ach-tex" aria-hidden />
      {size !== "emblem" ? <div className="ach-scrim" /> : null}
      <div className="ach-mark">
        <AchievementMark family={tier.family} />
      </div>
      {children}
      {hover && !locked ? <div className="ach-sheen" /> : null}
    </div>
  );
}

/** "Reached Dec 5, 2026" in the same words the milestone generator uses. */
export function reachedLabel(ms: number): string {
  return `Reached ${new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
}

type CardProps = {
  tier: AchievementTier;
  width: FaceWidth;
  /** Null renders the locked face. */
  reachedAt: number | null;
  sub?: string;
  ghost?: boolean;
  hover?: boolean;
  className?: string;
  /** Extra layers drawn over the art inside the face's clip, such as the tilt chrome. */
  overlay?: ReactNode;
};

export function AchievementCard({ tier, width, reachedAt, sub, ghost, hover, className, overlay }: CardProps) {
  return (
    <Face tier={tier} size="card" width={width} locked={reachedAt == null} ghost={ghost} hover={hover} className={className}>
      <div className="ach-text">
        <span className="ach-title">{tier.title}</span>
        <span className="ach-sub">{sub ?? (reachedAt != null ? reachedLabel(reachedAt) : "Locked")}</span>
      </div>
      {overlay}
    </Face>
  );
}

type BannerProps = {
  tier: AchievementTier;
  width: FaceWidth;
  title: string;
  sub?: string;
  className?: string;
};

export function AchievementBanner({ tier, width, title, sub, className }: BannerProps) {
  return (
    <Face tier={tier} size="banner" width={width} className={className}>
      <div className="ach-text">
        <span className="ach-title">{title}</span>
        {sub ? <span className="ach-sub">{sub}</span> : null}
      </div>
    </Face>
  );
}

/** The streak banner: the count leads, the last seven days sit under it as checks. */
export function AchievementStreakBanner({ tier, width, days, age, className }: { tier: AchievementTier; width: FaceWidth; days: number; age: string; className?: string }) {
  return (
    <Face tier={tier} size="banner" width={width} className={className}>
      <div className="ach-text">
        <p className="ach-streak-line">
          <b>
            <em>{days}</em>day streak
          </b>
          <span>{age}</span>
        </p>
        <div className="ach-week" aria-hidden>
          {Array.from({ length: 7 }, (_, i) => (
            <i key={i}>
              <Check strokeWidth={3.5} />
            </i>
          ))}
        </div>
      </div>
    </Face>
  );
}

export function AchievementEmblem({ tier, size, locked, ghost, className }: { tier: AchievementTier; size: number; locked: boolean; ghost?: boolean; className?: string }) {
  return <Face tier={tier} size="emblem" width={size} locked={locked} ghost={ghost} className={className} />;
}
