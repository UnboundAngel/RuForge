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

const CRASH_OVERLAY_NOTE =
  "Only the dynamic island stays above the overlay. Hover it for the in-pill capture icon; after capture the island widens with the filename. Tap that row to annotate. Reload or Escape dismisses.";

const PREVIEWS: SettingsActionRowProps[] = [
  {
    title: "Replay onboarding",
    description: "Open the welcome and feature walkthrough overlay.",
    keywords: "welcome tutorial first run",
    action: "Replay",
    onAction: requestReplayOnboardingPreview,
  },
  {
    title: "Preview Discord onboarding",
    description: "Island walkthrough for Discord Rich Presence only (skips older steps).",
    keywords: "rich presence walkthrough",
    action: "Preview",
    onAction: requestDiscordOnboardingPreview,
  },
  {
    title: "Preview playlists onboarding",
    description: "Island walkthrough for the playlists overhaul, with the demo playlist shown even if you have real ones.",
    keywords: "video playlists walkthrough reorder suggested",
    action: "Preview",
    onAction: requestPlaylistsOnboardingPreview,
  },
  {
    title: "Preview boot splash",
    description: "Show the startup screen with the current nav mode background. Click anywhere or press Escape to dismiss.",
    keywords: "startup loading",
    action: "Preview",
    onAction: () => void emit("debug-preview-boot-splash"),
  },
  {
    title: "Preview UI crash screen",
    description: `React error boundary fallback. ${CRASH_OVERLAY_NOTE}`,
    keywords: "error boundary react",
    action: "Preview",
    onAction: () => void emit("debug-preview-crash-ui"),
  },
  {
    title: "Preview fatal crash screen",
    description: `Renderer or out-of-memory fallback. ${CRASH_OVERLAY_NOTE}`,
    keywords: "renderer out of memory oom",
    action: "Preview",
    onAction: () => void emit("debug-preview-crash-fatal"),
  },
];

export function ScreenPreviewsSection() {
  const notesPreview = useCardNotesPreview();
  return (
    <SettingsSection title="Screen previews" keywords="preview onboarding splash boot crash fatal island walkthrough overlay">
      {import.meta.env.DEV ? (
        <div className="hidden" aria-hidden>
          <ScheduledSlot name="recap.extra" year={new Date().getFullYear()} />
        </div>
      ) : null}
      {PREVIEWS.map((row) => (
        <SettingsActionRow key={row.title} {...row} />
      ))}
      <SettingItem
        title="Preview upload island"
        description="Stage the 3 newest unseen uploads on the island and minimize the main window. Marks nothing seen."
        keywords="channel uploads dynamic island"
        onClick={() => void previewUploadIsland()}
      />
      <SettingItem
        title="Show all card notes"
        description="Every achievement card back shows its handwritten note, collected or not. Changes no stats. Resets on restart."
        keywords="achievements card back note handwritten locked"
        active={notesPreview}
        control={<Switch checked={notesPreview} onChange={setCardNotesPreview} />}
      />
      {import.meta.env.DEV ? (
        <SettingsActionRow
          title="Preview stats extra slot"
          description="Open the scheduled slideshow on the stats extra mount (live stats when available, otherwise sample data)."
          keywords="scheduled slideshow stats extra"
          action="Open"
          onAction={requestStatsExtraSlotPreview}
        />
      ) : null}
    </SettingsSection>
  );
}
