import { AchievementsPage } from "@/components/achievements/AchievementsPage";
import { MusicStatsView } from "./MusicStatsView";

/** Pages that open from the Music profile and lead back to it. */
export function MusicProfileSubpage({ kind, onBack }: { kind: "stats" | "achievements"; onBack: () => void }) {
  return kind === "achievements" ? <AchievementsPage /> : <MusicStatsView onBack={onBack} />;
}
