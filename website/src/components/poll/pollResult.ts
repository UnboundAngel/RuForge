type Option = { id: string; label: string; percent: number };

export const SEEN_EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';

export function closedOn(date: string) {
  const day = new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `closed ${day}`;
}

export function rankOptions<T extends Option>(poll: { options: T[] }): T[] {
  return [...poll.options].sort((a, b) => b.percent - a.percent);
}
