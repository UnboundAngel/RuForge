// Scope registry: the one place that knows which paths are app, website, or cross the boundary.
// Paths are repo-relative; backslashes are normalized. No other script hardcodes `website/`.
import { existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Content the site renders, outside website/. */
const WEBSITE_ROOTS = ["website", "docs/ruforge/website", "docs/ruforge/legal"];

/** Generated from the app side and committed with an app push. tools-v2.json is include_str!'d by Rust. */
export const BRIDGE_OUT = [
  "website/src/content/upcoming.json",
  "website/public/tools.json",
  "website/public/tools-v2.json",
  "website/public/announcements.json",
  "website/public/unlocks.json",
  "website/functions/_shared/announcePubkey.ts",
];

/** Files both sides compile: exact files, or a trailing "/" for a whole folder. Derived from the import closure of
 * src/components/system-center/ReleaseNotesParts.tsx and src/lib/releaseNotes.ts (glob of releases/*.md). */
export const SHARED_IMPORTS = [
  "website/src/content/releases/",
  "website/src/content/roadmap.json",
  "website/src/lib/releaseNotes.ts",
  "website/src/lib/roadmapFieldNotes.ts",
  "website/src/lib/releaseAreaIcons.ts",
  "website/src/components/ReleaseGroupList.tsx",
  "website/src/components/releaseAreaParts.tsx",
  "website/src/components/PartsTray.tsx",
  "website/src/components/PartsTreeLine.tsx",
  "website/src/components/RoadmapGlyphs.tsx",
  "website/src/components/releaseGroups.css",
  "website/src/components/partsTray.css",
  "website/src/components/releaseTileArt/",
  // The other direction: releaseAreaIcons.ts draws with the app icons, so changing them affects both.
  "src/components/icons/blade/",
];

/** Root files and folders the site build reads outside website/. Documented, not scoped. */
export const WEBSITE_READS = [
  "updater.json",
  "STATE.md",
  "docs/ruforge/legal/",
  // Snippet sources named in website/src/lib/builtWithCodeExamples.ts, read through readCodeSnippet.ts from the repo root.
  "src/",
  "src-tauri/",
  "vite.config.ts",
];

const norm = (p) => p.replace(/\\/g, "/").replace(/^\.\//, "");
const matches = (p, entry) => (entry.endsWith("/") ? p.startsWith(entry) : p === entry);
const under = (p, root) => p === root || p.startsWith(root + "/");

export function classify(path) {
  const p = norm(path);
  if (BRIDGE_OUT.includes(p)) return "bridge-out";
  if (SHARED_IMPORTS.some((e) => matches(p, e))) return "shared";
  if (WEBSITE_ROOTS.some((r) => under(p, r))) return "website";
  return "app";
}

/** shared => both, bridge-out => app. */
export function scopesOf(paths) {
  const out = new Set();
  for (const path of paths) {
    const c = classify(path);
    if (c === "website") out.add("website");
    else if (c === "shared") out.add("website").add("app");
    else out.add("app");
  }
  return out;
}

const exclude = (p) => `:(exclude)${p}`;

/** Pathspecs for `git add` / `git diff`. An exclude beats any explicit include in the same call (verified with
 * `git add -n`), so the 'app' spec cannot re-add bridge-out/shared files: callers run a second
 * `git add -- ...appExtraPaths()` after `git add -- ...pathspecFor('app')`. */
export function pathspecFor(scope) {
  if (scope === "all") return ["."];
  if (scope === "website") {
    return [
      ...WEBSITE_ROOTS,
      ...BRIDGE_OUT.map(exclude),
      ...SHARED_IMPORTS.map((e) => exclude(e.replace(/\/$/, ""))),
    ];
  }
  if (scope === "app") return [".", ...WEBSITE_ROOTS.map(exclude)];
  throw new Error(`unknown scope: ${scope}`);
}

function walk(rel, out) {
  const abs = join(ROOT, rel);
  if (!existsSync(abs)) return;
  if (!statSync(abs).isDirectory()) {
    out.push(rel);
    return;
  }
  for (const name of readdirSync(abs)) walk(`${rel}/${name}`, out);
}

/** Bridge-out and shared files that exist on disk: they ride with the app commit but sit under excluded folders. */
export function appExtraPaths() {
  const out = [];
  for (const e of [...BRIDGE_OUT, ...SHARED_IMPORTS]) walk(e.replace(/\/$/, ""), out);
  return out;
}
