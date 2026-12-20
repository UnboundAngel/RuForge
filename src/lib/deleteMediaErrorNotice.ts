/** Rust prefixes a delete that failed because the file's drive has no usable trash (Linux). */
const NO_TRASH_PREFIX = "NO_TRASH: ";

export function isNoTrashError(e: unknown): boolean {
  return (e instanceof Error ? e.message : String(e)).startsWith(NO_TRASH_PREFIX);
}

/**
 * The toast for a failed `delete_media` / `delete_media_batch`. A drive without a usable trash and
 * a file still in use are warnings with their own wording; anything else is a generic error.
 */
export function deleteMediaErrorNotice(
  e: unknown,
  noun: string,
): { message: string; type: "warning" | "error" } {
  const msg = e instanceof Error ? e.message : String(e);
  if (isNoTrashError(msg)) {
    return {
      message: `This drive has no trash RuForge can use, so the ${noun} stayed on disk.`,
      type: "warning",
    };
  }
  if (/os error 32|being used by another process/i.test(msg)) {
    return {
      message: "This file is still in use. Close the player, wait a moment, then try again.",
      type: "warning",
    };
  }
  return { message: `Failed to delete ${noun}.`, type: "error" };
}
