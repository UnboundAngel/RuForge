const KEY = "rf_companion_searches";
const MAX = 12;

export function readSearches(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function write(next: string[]): string[] {
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
  return next;
}

/** Same term under another casing moves to the top instead of repeating. */
export function pushSearch(term: string): string[] {
  const t = term.trim();
  if (t.length < 2) return readSearches();
  const key = t.toLowerCase();
  return write([t, ...readSearches().filter((v) => v.toLowerCase() !== key)].slice(0, MAX));
}

export function dropSearch(term: string): string[] {
  return write(readSearches().filter((v) => v !== term));
}

export function clearSearches(): string[] {
  return write([]);
}
