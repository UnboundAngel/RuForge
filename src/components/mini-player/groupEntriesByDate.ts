import type { GalleryEntry } from "@/types";

export const groupEntriesByDate = (entries: GalleryEntry[]) => {
  const sorted = [...entries].sort((a, b) => {
    const timeA = a.kind === 'media' ? a.created : (a.items[0]?.created || 0);
    const timeB = b.kind === 'media' ? b.created : (b.items[0]?.created || 0);
    return timeB - timeA;
  });

  const groups: { [key: string]: GalleryEntry[] } = {};

  sorted.forEach(entry => {
    const timestamp = entry.kind === 'media' ? entry.created : (entry.items[0]?.created || 0);
    const date = new Date(timestamp * 1000);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    let dateLabel = "";
    if (date.toDateString() === today.toDateString()) {
      dateLabel = "Today";
    } else if (date.toDateString() === yesterday.toDateString()) {
      dateLabel = "Yesterday";
    } else {
      dateLabel = date.toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: date.getFullYear() !== today.getFullYear() ? 'numeric' : undefined
      });
    }

    if (!groups[dateLabel]) groups[dateLabel] = [];
    groups[dateLabel].push(entry);
  });

  return groups;
};
