import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";

/**
 * Game icons by game id for every surface that draws a game tag. The Games module fills it; core
 * only reads, so tag chips in the library and Explorer get icons without a Games view mounted.
 */
export const useGameIconsStore = keepAcrossHmr(import.meta.hot, () =>
  create<{ icons: Record<string, string> }>(() => ({ icons: {} })),
);

export function setGameIcons(icons: Record<string, string>): void {
  const prev = useGameIconsStore.getState().icons;
  const keys = Object.keys(icons);
  if (keys.length === Object.keys(prev).length && keys.every((k) => prev[k] === icons[k])) return;
  useGameIconsStore.setState({ icons });
}

export function useGameIcon(gameId: string | undefined): string | null {
  return useGameIconsStore((s) => (gameId ? (s.icons[gameId] ?? null) : null));
}
