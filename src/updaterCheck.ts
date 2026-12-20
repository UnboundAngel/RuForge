import { getVersion } from "@tauri-apps/api/app";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { isStoreInstall } from "./lib/storeInstall";
import { isLinuxPlatform } from "./platformPaths";
import { teaserNotesFromUpdaterBody } from "./updatePostInstall";

export type UpdateCheckResult =
  | { kind: "available"; update: Update; version: string; teaserNotes: string }
  | { kind: "up-to-date"; note: string }
  | { kind: "store"; note: string }
  | { kind: "error"; message: string };

const STORE_NOTE = "The Microsoft Store keeps this copy of RuForge updated.";

/**
 * The updater plugin looks up this OS's download before it compares versions, so a release
 * without Linux files makes every Linux check fail with TargetsNotFound / TargetNotFound.
 */
function isMissingPlatformError(message: string): boolean {
  return message.includes("found in the response `platforms` object");
}

const upToDate = (version: string): UpdateCheckResult => ({ kind: "up-to-date", note: `You're up to date (v${version}).` });

export async function runUpdateCheck(): Promise<UpdateCheckResult> {
  if (import.meta.env.DEV) {
    return { kind: "error", message: "update checks are off in dev builds" };
  }
  if (await isStoreInstall()) return { kind: "store", note: STORE_NOTE };
  let currentVersion = "";
  try {
    currentVersion = await getVersion();
    const next = await check();
    if (!next) return upToDate(currentVersion);
    return {
      kind: "available",
      update: next,
      version: next.version,
      teaserNotes: teaserNotesFromUpdaterBody(next.body ?? ""),
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (currentVersion && isLinuxPlatform() && isMissingPlatformError(message)) return upToDate(currentVersion);
    return { kind: "error", message };
  }
}
