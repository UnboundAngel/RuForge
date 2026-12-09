import upcoming from '../content/upcoming.json';

export interface UpcomingRelease {
  version: string | null;
  updated: string;
  additions: string[];
  fixes: string[];
}

/** Lines from the change files in the repo, written by `node scripts/changes.mjs upcoming` on every commit and push. */
export function readUpcomingRelease(): UpcomingRelease | null {
  const data = upcoming as UpcomingRelease;
  return data.additions.length || data.fixes.length ? data : null;
}
