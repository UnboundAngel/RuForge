import updaterManifest from "../../updater.json";
import { version as BUILT_VERSION } from "../../package.json";
import { buildPostInstallPayload, readLastWhatsNew, type PostInstallPayload } from "@/updatePostInstall";

type ReleaseTag = "look" | "under-the-hood";

export type ReleaseGroup = {
  headline: string;
  tag: ReleaseTag;
  additions: string[];
  fixes: string[];
};

export type PastRelease = {
  version: string;
  date: string;
  additions: string[];
  fixes: string[];
  groups: ReleaseGroup[];
};

// The website's release pages are the archive; the release step writes them after the build, so a
// bundle holds every release before its own.
const releasePages = import.meta.glob("../../website/src/content/releases/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

function unquote(value: string): string {
  const v = value.trim();
  if (!v.startsWith('"')) return v;
  try {
    return JSON.parse(v) as string;
  } catch {
    return v.slice(1, -1);
  }
}

type ParseState = { out: PastRelease; group: ReleaseGroup | null; list: string[] | null };

function listFor(key: string, owner: { additions: string[]; fixes: string[] }): string[] | null {
  if (key === "additions") return owner.additions;
  if (key === "fixes") return owner.fixes;
  return null;
}

function readTopKey(s: ParseState, line: string): boolean {
  const m = /^(\w+):\s*(.*)$/.exec(line);
  if (!m) return false;
  const [, key, value] = m;
  s.group = null;
  if (key === "version") s.out.version = unquote(value);
  if (key === "date") s.out.date = unquote(value);
  s.list = listFor(key, s.out);
  return true;
}

function readGroupStart(s: ParseState, line: string): boolean {
  const m = /^\s{2}-\s+headline:\s*(.+)$/.exec(line);
  if (!m) return false;
  s.group = { headline: unquote(m[1]), tag: "look", additions: [], fixes: [] };
  s.out.groups.push(s.group);
  s.list = null;
  return true;
}

function readGroupKey(s: ParseState, line: string): boolean {
  const m = /^\s{4}(\w+):\s*(.*)$/.exec(line);
  if (!m || !s.group) return false;
  const [, key, value] = m;
  if (key === "tag") s.group.tag = unquote(value) === "under-the-hood" ? "under-the-hood" : "look";
  s.list = listFor(key, s.group);
  return true;
}

function readItem(s: ParseState, line: string): boolean {
  const m = /^\s*-\s+(.+)$/.exec(line);
  if (!m || !s.list) return false;
  s.list.push(unquote(m[1]));
  return true;
}

const LINE_READERS = [readTopKey, readGroupStart, readGroupKey, readItem];

/** Reads the small YAML front matter `prep:website-release` writes; nothing else lives in it. */
function parseReleasePage(raw: string): PastRelease | null {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(raw)?.[1];
  if (!front) return null;
  const s: ParseState = { out: { version: "", date: "", additions: [], fixes: [], groups: [] }, group: null, list: null };
  for (const line of front.split(/\r?\n/)) LINE_READERS.some((read) => read(s, line));
  return s.out.version ? s.out : null;
}

export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** A build never holds its own release page, so its date comes from the manifest it shipped with. */
export function bundledReleaseDate(version: string): string {
  return updaterManifest.version === version ? updaterManifest.pub_date.slice(0, 10) : "";
}

let pastCache: PastRelease[] | null = null;

/** Every archived release, newest first. */
export function pastReleases(): PastRelease[] {
  if (pastCache) return pastCache;
  pastCache = Object.values(releasePages)
    .map(parseReleasePage)
    .filter((r): r is PastRelease => r != null)
    .sort((a, b) => compareVersions(b.version, a.version));
  return pastCache;
}

/**
 * The notes for the version this build is. The release step writes them into `updater.json` before
 * the signed build, so they ship inside it; a version bumped without notes falls back to the archive.
 */
function bundledWhatsNew(): PostInstallPayload | null {
  if (updaterManifest.version === BUILT_VERSION && updaterManifest.notes) {
    return buildPostInstallPayload(BUILT_VERSION, updaterManifest.notes);
  }
  const page = pastReleases().find((r) => r.version === BUILT_VERSION);
  if (!page) return null;
  // The dialog draws its tiles from `- **Area**: text` bullets, so the archive lines are rewritten into that shape.
  const notes = page.additions
    .map((line) => {
      const cut = line.indexOf(": ");
      return cut > 0 ? `- **${line.slice(0, cut)}**: ${line.slice(cut + 2)}` : `- ${line}`;
    })
    .join("\n");
  return { version: page.version, notes, additions: page.additions.map((text) => ({ text })), fixes: page.fixes.map((text) => ({ text })) };
}

/** What the What's new button opens: the last post-install notes when they are this version's, else the bundled ones. */
export function whatsNewToShow(): PostInstallPayload | null {
  const last = readLastWhatsNew();
  const bundled = bundledWhatsNew();
  if (last?.version !== BUILT_VERSION) return bundled ?? last;
  // The old version's updater saved these notes, and one from before cards existed drops them; this build's own copy still has them.
  return last.groups || !bundled?.groups ? last : { ...last, groups: bundled.groups };
}
