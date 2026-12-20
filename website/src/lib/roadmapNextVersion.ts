import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function readVersion(file: string, pick: (text: string) => unknown): string | null {
  try {
    const version = pick(readFileSync(join(process.cwd(), file), 'utf-8'));
    return typeof version === 'string' && /^\d+\.\d+\.\d+$/.test(version) ? version : null;
  } catch {
    return null;
  }
}

/** The upcoming version at build time, from `upcoming.json` (STATE.md is private, so the public site build never sees it). Drops a `.0` patch so `0.5.0` reads as `0.5`. */
export function readNextVersion(): string | null {
  const version =
    readVersion('src/content/upcoming.json', (t) => JSON.parse(t).version) ??
    readVersion('../STATE.md', (t) => t.match(/^Shipping version:\s*(\d+\.\d+\.\d+)/m)?.[1]);
  return version ? version.replace(/\.0$/, '') : null;
}
