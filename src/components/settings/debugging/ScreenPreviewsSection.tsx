import { emit } from "@tauri-apps/api/event";
import {
  requestDiscordOnboardingPreview,
  requestPlaylistsOnboardingPreview,
  requestReplayOnboardingPreview,
} from "../../../lib/onboardingDebugPreview";
import { requestStatsExtraSlotPreview } from "../../../lib/statsExtraSlotPreview";
import { ScheduledSlot } from "@/components/scheduled/ScheduledSlot";
import { setCardNotesPreview, useCardNotesPreview } from "@/lib/cardNotesPreview";
import { Switch } from "../../ui/Switch";
import { SettingItem, SettingsSection } from "../settingsChrome";
import { SettingsActionRow, type SettingsActionRowProps } from "../SettingsButton";
import { previewUploadIsland } from "../previewUploadIsland";
import { showGithubStarTip } from "@/components/tips/useGithubStarAsk";
import { showTip } from "@/components/tips/tipStore";
import { openWelcomePreview } from "@/components/welcome/welcomeStore";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { StepsPreviewRow } from "./StepsPreviewRow";

const CRASH_OVERLAY_NOTE =
  "Only the dynamic island stays on top. Hover it to capture; tap the capture row it shows to annotate. Reload or Escape closes it.";

const TOURS: SettingsActionRowProps[] = [
  {
    title: "Replay the whole tour",
    description: "Runs the welcome and every island tip again, for this launch only. Your saved progress stays as it is.",
    keywords: "onboarding welcome tutorial first run walkthrough replay",
    action: "Play",
    onAction: requestReplayOnboardingPreview,
  },
  {
    title: "Fresh-install welcome",
    description:
      "The welcome a new user gets. The tools download is faked on real timings (about 13 seconds), so every state shows; nothing installs.",
    keywords: "welcome first run quests pen tools download onboarding",
    action: "Show",
    onAction: () => {
      useRuforgeStore.getState().closeSettings();
      openWelcomePreview(true);
    },
  },
  {
    title: "Discord tour",
    description: "Only the island tips for Discord status.",
    keywords: "rich presence walkthrough onboarding",
    action: "Play",
    onAction: requestDiscordOnboardingPreview,
  },
  {
    title: "Playlists tour",
    description: "Only the island tips for playlists, with the demo playlist shown even if you have real ones.",
    keywords: "video playlists walkthrough reorder suggested onboarding",
    action: "Play",
    onAction: requestPlaylistsOnboardingPreview,
  },
  {
    title: "GitHub star ask",
    description: "The one-time tip that asks for a star after a download. Answering it here does not count.",
    keywords: "tip star github ask preview",
    action: "Show",
    onAction: () => showGithubStarTip(),
  },
  {
    title: "Tip that points at a button",
    description: "Closes Settings and shows the tools tip with its ink trail drawn to the Download button. Answering it does nothing.",
    keywords: "tip trail ink pointer anchor tools preview",
    action: "Show",
    onAction: () => {
      useRuforgeStore.getState().closeSettings();
      showTip({
        id: "preview-trail",
        message: "Downloads need ffmpeg and yt-dlp first. One time, about 94 MB.",
        emphasis: "about 94 MB",
        action: { label: "Download", run: () => {} },
        dismissLabel: "Later",
        anchor: "downloads",
      });
    },
  },
];

const SCREENS: SettingsActionRowProps[] = [
  {
    title: "Startup screen",
    description: "The boot splash, on the current mode's background. Click anywhere or press Escape to close it.",
    keywords: "boot splash startup loading preview",
    action: "Show",
    onAction: () => void emit("debug-preview-boot-splash"),
  },
  {
    title: "Crash screen",
    description: `What shows when one part of the app breaks. ${CRASH_OVERLAY_NOTE}`,
    keywords: "error boundary react ui crash preview",
    action: "Show",
    onAction: () => void emit("debug-preview-crash-ui"),
  },
  {
    title: "Full crash screen",
    description: `What shows when the whole app dies or runs out of memory. ${CRASH_OVERLAY_NOTE}`,
    keywords: "fatal renderer out of memory oom crash preview",
    action: "Show",
    onAction: () => void emit("debug-preview-crash-fatal"),
  },
];

export function TourPreviewsSection() {
  return (
    <SettingsSection title="Tours and tips" keywords="preview onboarding tour tip walkthrough island welcome">
      {TOURS.map((row) => (
        <SettingsActionRow key={row.title} {...row} />
      ))}
      <StepsPreviewRow />
      <SettingItem
        title="New uploads on the island"
        description="Minimizes RuForge and pops your 3 newest unseen uploads from channels you follow up on the island, the way a real new upload would. Nothing gets marked as seen, and you need at least one unseen upload to see anything."
        keywords="channel uploads dynamic island preview"
        onClick={() => void previewUploadIsland()}
      />
    </SettingsSection>
  );
}

export function ScreenPreviewsSection() {
  const notesPreview = useCardNotesPreview();
  return (
    <SettingsSection title="Screens" keywords="preview splash boot crash fatal screen achievements">
      {import.meta.env.DEV ? (
        <div className="hidden" aria-hidden>
          <ScheduledSlot name="recap.extra" year={new Date().getFullYear()} />
        </div>
      ) : null}
      {SCREENS.map((row) => (
        <SettingsActionRow key={row.title} {...row} />
      ))}
      <SettingItem
        title="Show every achievement note"
        description="Every achievement card back shows its handwritten note, earned or not. Changes no stats. Resets on restart."
        keywords="achievements card back note handwritten locked"
        active={notesPreview}
        control={<Switch checked={notesPreview} onChange={setCardNotesPreview} />}
      />
      {import.meta.env.DEV ? (
        <SettingsActionRow
          title="Stats extra slot"
          description="Opens the slideshow in the stats extra slot, with live stats when there are some and sample data otherwise."
          keywords="scheduled slideshow stats extra preview"
          action="Open"
          onAction={requestStatsExtraSlotPreview}
        />
      ) : null}
    </SettingsSection>
  );
}
