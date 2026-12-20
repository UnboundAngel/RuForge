const WINDOWS_PATH = /^(?:[A-Za-z]:[\\/]|\\\\|\/\/)/;

/**
 * Identity key for a file path. Windows paths (drive letter or UNC) are case-insensitive and may
 * mix slashes, so they fold to lowercase backslashes. Everything else (Linux, macOS) is
 * case-sensitive and uses '/', so it stays as is: /Music/A.mp3 and /Music/a.mp3 are two files.
 */
export function pathKey(path: string): string {
  return WINDOWS_PATH.test(path) ? path.replace(/\//g, "\\").toLowerCase() : path;
}

function keySeparator(path: string): string {
  return WINDOWS_PATH.test(path) ? "\\" : "/";
}

/** `pathKey` for a folder: trailing separators dropped, except on a root like "/" or "c:\". */
export function dirKey(dir: string): string {
  const key = pathKey(dir);
  const sep = keySeparator(dir);
  let end = key.length;
  while (end > 0 && key[end - 1] === sep) end--;
  const trimmed = key.slice(0, end);
  if (!trimmed) return key && sep;
  return sep === "\\" && /^[a-z]:$/.test(trimmed) ? `${trimmed}\\` : trimmed;
}

/** True when `path` is `dir` itself or sits under it, so /a/Media never contains /a/MediaArchive. */
export function isPathInside(path: string, dir: string): boolean {
  const d = dirKey(dir);
  if (!d) return false;
  const p = dirKey(path);
  if (p === d) return true;
  const sep = keySeparator(dir);
  return p.startsWith(d.endsWith(sep) ? d : `${d}${sep}`);
}

/**
 * '\' separates in Windows paths and in relative ones (a playlist written on Windows). In a Linux
 * or macOS absolute path it is a legal file-name character, so "/m/AC\DC.mp3" is one file.
 */
function backslashSeparates(path: string): boolean {
  return WINDOWS_PATH.test(path) || !path.startsWith("/");
}

function lastSeparator(path: string): number {
  const slash = path.lastIndexOf("/");
  return backslashSeparates(path) ? Math.max(slash, path.lastIndexOf("\\")) : slash;
}

export function pathBaseName(path: string): string {
  return path.slice(lastSeparator(path) + 1);
}

/** A file name as a match key: folded only when it lives in `inPath`'s Windows folder, like `pathKey`. */
export function fileNameKey(name: string, inPath: string): string {
  return WINDOWS_PATH.test(inPath) ? name.toLowerCase() : name;
}

export function baseNameKey(path: string): string {
  return fileNameKey(pathBaseName(path), path);
}

/** Everything before the last separator; "" when there is none or it is the leading "/". */
export function pathDirName(path: string): string {
  return path.slice(0, Math.max(lastSeparator(path), 0));
}

export function pathSegments(path: string): string[] {
  return path.split(backslashSeparates(path) ? /[\\/]/ : "/");
}

/** The separator to write into `path`: the one it already uses. */
export function pathSeparator(path: string): string {
  return backslashSeparates(path) && path.includes("\\") ? "\\" : "/";
}

/** For keys and pattern matches that read '/' only; a Linux file name keeps its '\'. */
export function toSlashes(path: string): string {
  return pathSegments(path).join("/");
}

/** Joins names onto `dir` with the separator `dir` already uses, dropping its trailing ones. */
export function pathJoin(dir: string, ...names: string[]): string {
  const trailing = backslashSeparates(dir) ? /[\\/]+$/ : /\/+$/;
  return [dir.replace(trailing, ""), ...names].join(pathSeparator(dir));
}
