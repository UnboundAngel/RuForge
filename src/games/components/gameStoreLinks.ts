import { ExternalLink, Globe } from "@/components/icons/blade/icons";
import { steamStoreUrl, type GameDetails } from "../lib/gameInfo";

export type StoreLink = { label: string; short: string; url: string; icon: typeof Globe };

/** Store page first, then the official site. */
export function storeLinks(details: GameDetails | null): StoreLink[] {
  if (!details) return [];
  const links: StoreLink[] = [];
  const steamAppId = details.steamAppId ?? undefined;
  if (steamAppId != null) {
    links.push({ label: "Steam store page", short: "Steam", url: steamStoreUrl(steamAppId), icon: ExternalLink });
  } else if (details.storeUrl) {
    links.push({ label: "Microsoft Store page", short: "Microsoft Store", url: details.storeUrl, icon: ExternalLink });
  }
  if (details.website) links.push({ label: "Official website", short: "Website", url: details.website, icon: Globe });
  return links;
}
