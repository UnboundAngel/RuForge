import { useRuforgeStore } from "@/store/ruforgeStore";
import type { AchievementFamily } from "./achievementCatalog";

/** Opens the Achievements page under the Music profile, scrolled to `family` when given, with `tier` raised and turned over. */
export function openAchievements(family?: AchievementFamily, tier?: string) {
  useRuforgeStore.setState({ musicDetail: { kind: "achievements", family, tier } });
}

/** From outside Music (notifications, What's new): switch modes first, then land on the page or on a card. */
export function openAchievementCard(family?: AchievementFamily, tier?: string) {
  localStorage.setItem("ruforge-nav-mode", "music");
  useRuforgeStore.setState({ navMode: "music", musicDetail: { kind: "achievements", family, tier } });
}

export function backToProfile() {
  useRuforgeStore.setState({ musicDetail: { kind: "profile" } });
}
