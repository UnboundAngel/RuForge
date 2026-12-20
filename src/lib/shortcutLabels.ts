import { isLinuxPlatform } from "../platformPaths";

export function isMacPlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Mac|iPhone|iPad|iPod/.test(navigator.platform);
}

export const altKeyLabel = () => (isMacPlatform() ? "⌥" : "Alt");
export const modKeyLabel = () => (isMacPlatform() ? "⌘" : "Ctrl");

/** Many Linux window managers grab Alt+drag to move windows, so the "move instead of add" drag modifier is Shift there. */
export const dragMoveKey = (): "Alt" | "Shift" => (isLinuxPlatform() ? "Shift" : "Alt");
export const dragMoveKeyLabel = () => (dragMoveKey() === "Shift" ? "Shift" : altKeyLabel());
