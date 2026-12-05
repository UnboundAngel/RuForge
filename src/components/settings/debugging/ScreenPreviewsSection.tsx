import { emit } from "@tauri-apps/api/event";
import {
  requestDiscordOnboardingPreview,
  requestPlaylistsOnboardingPreview,
  requestReplayOnboardingPreview,
} from "../../../lib/onboardingDebugPreview";
import { requestStatsExtraSlotPreview } from "../../../lib/statsExtraSlotPreview";
import { ScheduledSlot } from "@/components/scheduled/ScheduledSlot";
import { previewLevelingBacklogPrompt } from "@/playback/loudness/useLevelingBacklogPrompt";
import { setCardNotesPreview, useCardNotesPreview } from "@/lib/cardNotesPreview";
import { Switch } from "../../ui/Switch";
import { SettingItem, SettingsSection } from "../settingsChrome";
import { previewUploadIsland } from "../previewUploadIsland";
import { DebugButton } from "./DebugButton";

export function ScreenPreviewsSection() {
  const notesPreview = useCardNotesPreview();
  return (
    <SettingsSection variant="group"
      title="Screen previews"
      keywords="preview onboarding splash boot crash fatal island walkthrough overlay"
    >
      {import.meta.env.DEV ? (
        <div className="hidden" aria-hidden>
          <ScheduledSlot name="recap.extra" year={new Date().getFullYear()} />
        </div>
      ) : null}
      <SettingItem
        title="Replay onboarding"
        description="Open the welcome and feature walkthrough overlay."
        keywords="welcome tutorial first run"
        control={<DebugButton label="Replay" onClick={() => requestReplayOnboardingPreview()} />}
      />
      <SettingItem
        title="Preview Discord onboarding"
        description="Island walkthrough for Discord Rich Presence only (skips older steps)."
        keywords="rich presence walkthrough"
        control={<DebugButton label="Preview" onClick={() => requestDiscordOnboardingPreview()} />}
      />
      <SettingItem
        title="Preview playlists onboarding"
        description="Island walkthrough for the playlists overhaul, with the demo playlist shown even if you have real ones."
        keywords="video playlists walkthrough reorder suggested"
        control={<DebugButton label="Preview" onClick={() => requestPlaylistsOnboardingPreview()} />}
      />
      <SettingItem
        title="Preview boot splash"
        description="Show the startup screen with the current nav mode background. Click anywhere or press Escape to dismiss."
        keywords="startup loading"
        control={<DebugButton label="Preview" onClick={() => void emit("debug-preview-boot-splash")} />}
      />
      <SettingItem
        title="Preview UI crash screen"
        description="React error boundary fallback. Only the dynamic island stays above the overlay. Hover it for the in-pill capture icon; after capture the island widens with the filename. Tap that row to annotate. Reload or Escape dismisses."
        keywords="error boundary react"
        control={<DebugButton label="Preview" onClick={() => void emit("debug-preview-crash-ui")} />}
      />
      <SettingItem
        title="Preview fatal crash screen"
        description="Renderer or out-of-memory fallback. Only the dynamic island stays above the overlay. Hover it for the in-pill capture icon; after capture the island widens with the filename. Tap that row to annotate. Reload or Escape dismisses."
        keywords="renderer out of memory oom"
        control={<DebugButton label="Preview" onClick={() => void emit("debug-preview-crash-fatal")} />}
      />
      <SettingItem
        title="Preview volume smoothing tip"
        description="The one-time tip offering to smooth out older files in the background. Uses your real count when enough files are left, otherwise sample numbers. Answering it changes nothing."
        keywords="volume leveling loudness backlog popup"
        control={<DebugButton label="Preview" onClick={() => void previewLevelingBacklogPrompt()} />}
      />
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
        <SettingItem
          title="Preview stats extra slot"
          description="Open the scheduled slideshow on the stats extra mount (live stats when available, otherwise sample data)."
          keywords="scheduled slideshow stats extra"
          control={<DebugButton label="Open" onClick={() => requestStatsExtraSlotPreview()} />}
        />
      ) : null}
    </SettingsSection>
  );
}
