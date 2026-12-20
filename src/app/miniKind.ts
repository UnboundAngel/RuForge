import { getCurrentWindow } from "@tauri-apps/api/window";

export function miniKindFromWindowLabel(label: string): "video" | "music" | null {
  if (label === "mini") return "video";
  if (label === "music-mini") return "music";
  return null;
}

export function initialMiniKind(): "video" | "music" | null {
  try {
    return miniKindFromWindowLabel(getCurrentWindow().label);
  } catch {
    return null;
  }
}
