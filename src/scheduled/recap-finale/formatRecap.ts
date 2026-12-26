export function formatDurationShort(seconds: number): string {
  const s = Math.max(0, seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h >= 48) {
    const days = Math.floor(h / 24);
    return `${days} full day${days === 1 ? "" : "s"}`;
  }
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  if (m > 0) return `${m} min`;
  return `${Math.round(s)} sec`;
}
