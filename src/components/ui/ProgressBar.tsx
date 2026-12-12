import { cn } from "@/lib/utils";
import "@/styles/progress-bar.css";

/** Thin accent bar; `percent` is clamped to 0-100. */
export function ProgressBar({
  percent,
  track,
  className,
}: {
  percent: number;
  track?: "field";
  className?: string;
}) {
  return (
    <div className={cn("rf-progress", className)} data-track={track}>
      <div className="rf-progress-fill" style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
    </div>
  );
}
