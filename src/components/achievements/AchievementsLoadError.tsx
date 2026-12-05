/** Stands in for the skeleton when the first load failed, so the page and shelf are not stuck pulsing forever. */
export function AchievementsLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex items-center gap-3 text-[13px]">
      <p className="text-[color:var(--music-text-muted)]">Couldn't load your achievements.</p>
      <button
        type="button"
        onClick={onRetry}
        className="h-7 shrink-0 rounded-full bg-white/[0.08] px-3 text-[12px] font-bold text-white transition-[background-color,transform] hover:bg-white/[0.12] active:scale-[0.97]"
      >
        Retry
      </button>
    </div>
  );
}
