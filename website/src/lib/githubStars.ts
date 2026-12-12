export const GITHUB_MARK_PATH =
  'M12 2C6.477 2 2 6.484 2 12.021c0 4.428 2.865 8.184 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.001 10.001 0 0022 12.021C22 6.484 17.523 2 12 2z';

const SESSION_KEY = 'rf-gh-stars';

let pending: Promise<number | null> | null = null;

// Storage throws in some locked-down browsers; the count still loads, just once per page.
function readSession(): number | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw === null ? null : Number(raw);
  } catch {
    return null;
  }
}

function writeSession(stars: number) {
  try {
    sessionStorage.setItem(SESSION_KEY, String(stars));
  } catch {
    /* see readSession */
  }
}

async function fetchStars(): Promise<number | null> {
  try {
    const res = await fetch('/api/stars');
    if (!res.ok) return null;
    const { stars } = (await res.json()) as { stars?: unknown };
    if (typeof stars !== 'number') return null;
    writeSession(stars);
    return stars;
  } catch {
    return null;
  }
}

/** One request per tab session; page swaps and the download screen reuse it. */
export function loadGithubStars(): Promise<number | null> {
  const cached = readSession();
  if (cached !== null && Number.isFinite(cached)) return Promise.resolve(cached);
  pending ??= fetchStars();
  return pending;
}

export function formatStars(n: number): string {
  return n < 1000 ? String(n) : `${(n / 1000).toFixed(n < 10000 ? 1 : 0).replace(/\.0$/, '')}k`;
}
