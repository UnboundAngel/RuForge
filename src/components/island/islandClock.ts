export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m.toString().padStart(2, "0")}m`;
  return `${m}:${(s % 60).toString().padStart(2, "0")}`;
}

export function formatRemaining(seconds: number): string {
  const s = Math.max(0, seconds);
  return s >= 3600 ? formatClock(s) : `-${formatClock(s)}`;
}
