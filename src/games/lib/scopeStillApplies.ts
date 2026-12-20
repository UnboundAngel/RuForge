import { explorerSearchQuery } from "@/components/navigation/explorerPageLabel";

export function normGameText(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

/** Only a search that drops the game name ends the scope; watch, channel and other pages keep it. */
export function scopeStillApplies(url: string, gameName: string): boolean {
  const query = explorerSearchQuery(url);
  if (query === null) return true;
  const name = normGameText(gameName);
  return name !== "" && normGameText(query).includes(name);
}
