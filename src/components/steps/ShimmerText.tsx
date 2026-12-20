import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import "./inkSteps.css";

/**
 * Muted text with a lighter band sweeping across it now and then, like a loading skeleton, so a step reads as busy
 * without a spinner. Only transforms move: the band slides one way while the bright copy inside slides back, so the
 * letters stay put and only the light travels. `children` replaces the muted base (an animated value); the band
 * still paints `text`.
 */
export function ShimmerText({
  text,
  className,
  children,
}: {
  text: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <span className={cn("rf-shimmer", className)}>
      {children ?? text}
      <span className="rf-shimmer-band" aria-hidden>
        <span className="rf-shimmer-copy">{text}</span>
      </span>
    </span>
  );
}
