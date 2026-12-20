import { invoke } from "@tauri-apps/api/core";
import { copyPlainText } from "@/lib/copyPlainText";
import { isLinuxPlatform } from "@/platformPaths";
import { useRuforgeStore } from "@/store/ruforgeStore";

export async function openInFileManager(path: string): Promise<void> {
  const trimmed = path.trim();
  if (!trimmed) return;
  await invoke("open_in_file_manager", { path: trimmed });
}

/** Full path as plain text (backslashes on Windows), the same thing Explorer's "Copy as path" gives minus the quotes. */
export async function copyFilePath(path: string): Promise<void> {
  const notify = useRuforgeStore.getState().notify;
  const trimmed = path.trim();
  if (!trimmed) return;
  // Only Windows paths (C:\..., \\server\...) get backslashes; a Linux path like /home/me must stay as is.
  const isWindowsStyle =
    /^[A-Za-z]:[\\/]/.test(trimmed)
    || /^\\\\/.test(trimmed)
    || (!isLinuxPlatform() && /^\/\//.test(trimmed));
  const text = isWindowsStyle ? trimmed.replace(/\//g, "\\") : trimmed;
  if (await copyPlainText(text)) notify("Path copied");
  else notify("Failed to write to clipboard.", "error");
}
