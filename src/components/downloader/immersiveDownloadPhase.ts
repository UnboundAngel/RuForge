export type ImmersiveDownloadPhase = "preparing" | "downloading" | "finishing";

export function resolveImmersiveDownloadPhase(opts: {
  transferStarted: boolean;
  progressStatus?: string | null;
  percentage: number;
  /** False when yt-dlp is not reporting a live transfer rate. */
  hasLiveSpeed?: boolean;
}): ImmersiveDownloadPhase {
  if (opts.progressStatus === "processing") return "finishing";
  if (!opts.transferStarted) return "preparing";
  // Video+audio mux often sits at 100% with no speed before `processing` lands.
  if (
    opts.percentage >= 100 &&
    opts.progressStatus === "downloading" &&
    !opts.hasLiveSpeed
  ) {
    return "finishing";
  }
  return "downloading";
}
