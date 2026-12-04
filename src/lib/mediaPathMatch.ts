/** Windows-safe key for path lookups: one form for gallery rows and Rust/ffmpeg paths. */
export const mediaPathKey = (path: string) => path.replace(/\//g, "\\").toLowerCase();

export function mediaPathsMatch(a: string, b: string): boolean {
  return mediaPathKey(a) === mediaPathKey(b);
}

export function isPathInExtractingSet(
  filePath: string,
  extractingByPath: Record<string, boolean>,
): boolean {
  return Object.keys(extractingByPath).some(
    (p) => extractingByPath[p] && mediaPathsMatch(p, filePath),
  );
}
