import { formatApproxFileSize, formatDuration, formatTotalDuration } from "./downloaderFormat";
import { FlipText } from "../motion/FlipText";
import { ShimmerText } from "../steps/ShimmerText";

type Stat = {
  value: string;
  label: string;
  tooltip?: string;
  tone?: "shimmer" | "warn" | "quiet";
};

type QueueSize = { known: number; total: number; notEnoughStorage: number; overLimitOnly: boolean };

const TONE_CLASS = {
  shimmer: "",
  warn: "text-red-300/85",
  quiet: "text-stone-500",
};

function sizeStat(
  bytes: number | null | undefined,
  growing: boolean,
  queue: QueueSize | undefined,
): Stat | null {
  if (bytes == null || bytes <= 0) {
    if (!queue) return null;
    return growing
      ? { value: "Unknown", label: "Size", tooltip: "Still adding up sizes", tone: "shimmer" }
      : { value: "Unknown", label: "Size", tooltip: "No size known for these videos yet", tone: "quiet" };
  }
  const partial = !!queue && queue.known < queue.total;
  const short = queue?.notEnoughStorage ?? 0;
  return {
    value: `~${formatApproxFileSize(bytes)}${partial ? "+" : ""}`,
    label: "Size",
    tooltip: sizeTooltip(growing, partial, queue),
    tone: growing ? "shimmer" : short > 0 ? "warn" : undefined,
  };
}

// Same wording split as StorageBlockNote, so the stat and the rows name the same reason.
function sizeTooltip(growing: boolean, partial: boolean, queue: QueueSize | undefined): string {
  const short = queue?.notEnoughStorage ?? 0;
  if (queue && short > 0) {
    return queue.overLimitOnly
      ? `${short} of ${queue.total} videos would pass your library storage limit`
      : `Not enough storage for ${short} of ${queue.total} videos`;
  }
  if (queue && partial && !growing) return `Approximate size of ${queue.known} of ${queue.total} videos`;
  return growing ? "Still adding up sizes" : "Approximate size";
}

export function HeroStats({
  duration,
  bytes,
  isPlaylist,
  videoCount,
  keptCount,
  sizeGrowing = false,
  queueSize,
}: {
  duration: number;
  bytes: number | null | undefined;
  isPlaylist: boolean;
  videoCount: number;
  /** Rows still going to be downloaded after cancels. */
  keptCount?: number;
  /** The size is a running total that is still growing. */
  sizeGrowing?: boolean;
  /** Queued downloads: some rows may never get a size, and some may not fit on disk. */
  queueSize?: QueueSize;
}) {
  const stats: Stat[] = [];
  if (duration > 0) {
    stats.push({
      value: isPlaylist ? formatTotalDuration(duration) : formatDuration(duration),
      label: isPlaylist ? "Runtime" : "Length",
    });
  }
  if (isPlaylist) {
    const cut = keptCount != null && keptCount < videoCount;
    stats.push({
      value: cut ? `${keptCount} of ${videoCount}` : String(videoCount),
      label: videoCount === 1 ? "Video" : "Videos",
    });
  }
  const size = sizeStat(bytes, sizeGrowing, queueSize);
  if (size) stats.push(size);
  stats.push({ value: "YouTube", label: "Source" });

  return (
    <dl className="hidden items-end justify-center gap-x-10 gap-y-3 min-[600px]:flex sm:gap-x-14">
      {stats.map((s) => (
        <div key={s.label} className="flex flex-col-reverse items-center gap-1.5" data-tooltip={s.tooltip}>
          <dt className="text-[9px] font-black uppercase tracking-[0.3em] text-[color:var(--accent)] opacity-80">
            {s.label}
          </dt>
          <dd
            className={`font-display text-lg font-extrabold leading-none tracking-tight tabular-nums sm:text-2xl ${
              s.tone ? TONE_CLASS[s.tone] : "text-stone-100"
            }`}
          >
            {s.tone === "shimmer" ? (
              <ShimmerText text={s.value}>
                <FlipText text={s.value} />
              </ShimmerText>
            ) : (
              <FlipText text={s.value} />
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
