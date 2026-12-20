import { useState, useEffect, useRef } from "react";
import { Volume2, VolumeX, Volume1 } from "lucide-react";

export function MiniVolumeIcon({
  size,
  muted,
  volumePercent,
  className,
}: {
  size: number;
  muted: boolean;
  volumePercent: number;
  className?: string;
}) {
  if (muted || volumePercent <= 0) {
    return <VolumeX size={size} className={className} />;
  }
  if (volumePercent < 50) {
    return <Volume1 size={size} className={className} />;
  }
  return <Volume2 size={size} className={className} />;
}

export const Tooltip = ({ text, children, disabled = false }: { text: string; children: React.ReactNode; disabled?: boolean }) => {
  if (disabled) return <>{children}</>;
  return (
    <div className="relative flex flex-col items-center" data-tooltip={text}>
      {children}
    </div>
  );
};

export const MarqueeText = ({
  text,
  className,
  layoutKey,
}: {
  text: string;
  className?: string;
  /** Bumps overflow measurement when surrounding layout changes (e.g. tiny sidebar). */
  layoutKey?: boolean | number | string;
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [shouldMarquee, setShouldMarquee] = useState(false);

  useEffect(() => {
    const check = () => {
      if (containerRef.current && textRef.current) {
        const isOverflowing = textRef.current.offsetWidth > containerRef.current.offsetWidth;
        setShouldMarquee(isOverflowing);
      }
    };
    check();
    // A small delay to ensure layout is stable
    const t = setTimeout(check, 100);
    window.addEventListener('resize', check);
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', check);
    };
  }, [text, layoutKey]);

  return (
    <div ref={containerRef} className={`${className} overflow-hidden whitespace-nowrap`}>
      <div className={`flex w-max ${shouldMarquee ? "animate-marquee" : ""}`}>
        <span ref={textRef} className={shouldMarquee ? "pr-12" : ""}>{text}</span>
        {shouldMarquee && <span className="pr-12">{text}</span>}
      </div>
    </div>
  );
};
