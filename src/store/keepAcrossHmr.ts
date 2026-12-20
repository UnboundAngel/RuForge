/**
 * Vite can re-run a module under a new `?t=` URL when a component that imports it hot-swaps.
 * A store made again there starts empty under the swapped components while the rest of the
 * app keeps the old one (the Music now-playing bar vanished mid-song after any edit), so the
 * first instance is handed back for every later run. Store edits need a manual refresh.
 * A module that makes more than one store gives each its own `key`.
 */
export function keepAcrossHmr<T>(hot: ImportMeta["hot"], make: () => T, key = "instance"): T {
  if (!hot) return make();
  return (hot.data[key] ??= make()) as T;
}
