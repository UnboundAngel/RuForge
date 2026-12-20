import type { CompanionItem } from "./types";

export function shuffled<T>(list: T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Shuffled plays keep the tapped item first; `unshuffled` is what turning shuffle off restores. */
export function orderFrom(item: CompanionItem, list: CompanionItem[], shuffle: boolean) {
  if (!shuffle) return { order: list, unshuffled: null };
  return { order: [item, ...shuffled(list.filter((i) => i.id !== item.id))], unshuffled: list };
}

export function unloadMedia(els: (HTMLMediaElement | null)[]) {
  for (const el of els) {
    if (!el) continue;
    el.pause();
    el.removeAttribute("src");
    el.load();
  }
}

export function seekWhenReady(el: HTMLMediaElement, at: number) {
  const seekTo = () => { el.currentTime = at; };
  if (el.readyState >= 1) seekTo();
  else el.addEventListener("loadedmetadata", seekTo, { once: true });
}
