export type DraftRelease = { version: string; body: string };

/** The release the Settings > Debugging What's New preview pretends to have installed. */
export const MOCK_POST_INSTALL_VERSION = "0.11.1";

/** Mirrors a real `updater.json` body for the Settings > Debugging What's New preview. */
export const MOCK_POST_INSTALL_JSON = JSON.stringify({
  notes: [
    "# An early Christmas present",
    "- **Also**: You can drag a YouTube link in now, the X button actually quits with the tray off, most of the Settings tooltips got rewritten, and a pile of smaller fixes are in the changelog.",
  ].join("\n"),
});

/**
 * Newest `docs/agents/release/notes-<version>.json` draft, in the shape `updater.json` carries.
 * Dev only: the glob sits behind the DEV guard so production bundles never contain the draft.
 */
export const loadDraftRelease = () => load();

let load = async (): Promise<DraftRelease | null> => {
  if (!import.meta.env.DEV) return null;
  const files = import.meta.glob<string>("../../docs/agents/release/notes-*.json", {
    query: "?raw",
    import: "default",
  });
  const entries = Object.entries(files)
    .map(([path, load]) => ({ version: /notes-(.+)\.json$/.exec(path)?.[1] ?? "", load }))
    .filter((e) => e.version)
    .sort((a, b) => a.version.localeCompare(b.version, undefined, { numeric: true }));
  const newest = entries[entries.length - 1];
  if (!newest) return null;
  return { version: newest.version, body: await newest.load() };
};

// An open window's listener keeps this copy of the module, so a draft added later has to be handed to it.
import.meta.hot?.accept((next) => {
  if (next) load = next.loadDraftRelease;
});
