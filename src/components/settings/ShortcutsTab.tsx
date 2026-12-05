import { GamesShortcutsRows } from "@games";
import { cn } from "@/lib/utils";
import "../../styles/shortcuts-tab.css";
import { HOTKEY_ACTIONS, HOTKEY_GROUPS } from "../../lib/hotkeys";
import { resetAllHotkeys } from "../../hooks/useHotkeys";
import { isMacPlatform } from "../../lib/shortcutLabels";
import { askConfirm } from "../ConfirmDialog";
import { AppGlanceShortcutRows, LibraryGameShortcutRows } from "./GamesGatedShortcutRows";
import {
  FixedHotkeyKeys,
  HotkeyBindingControl,
  MOUSE_DOUBLE_CLICK,
  MOUSE_DRAG,
  MOUSE_SCROLL,
} from "./HotkeyBindingControl";
import { SettingItem, SettingsSection } from "./settingsChrome";

interface ShortcutsTabProps {
  isSearching: boolean;
  tabLabel: string;
  hasCustomBindings: boolean;
}

export function ShortcutsTab({ isSearching, tabLabel, hasCustomBindings }: ShortcutsTabProps) {
  return (
    <div
      className={cn(
        "rf-shortcuts-tab flex flex-col",
        isSearching && "rf-settings-search-group",
      )}
    >
      {isSearching ? <h3 className="rf-settings-search-group-title">{tabLabel}</h3> : null}
      <SettingsSection title="Customize" keywords="keyboard shortcuts hotkeys keybinds">
        <SettingItem
          title="Rebind any action"
          description="Click a key, then press the new one. Esc cancels, Backspace clears."
          control={
            <button
              type="button"
              disabled={!hasCustomBindings}
              onClick={() => {
                void askConfirm({
                  title: "Reset all shortcuts",
                  message: "Every action goes back to its default key.",
                  confirmLabel: "Reset",
                  tone: "accent",
                }).then((ok) => {
                  if (ok) resetAllHotkeys();
                });
              }}
              className="rf-settings-btn"
            >
              Reset all
            </button>
          }
        />
      </SettingsSection>
      {HOTKEY_GROUPS.map((group) => (
        <SettingsSection
          key={group.id}
          title={group.label}
          keywords={`keyboard shortcuts hotkeys ${group.keywords}`}
        >
          {HOTKEY_ACTIONS.filter((a) => a.group === group.id).map((action) => (
            <SettingItem
              key={action.id}
              title={action.label}
              description={action.description}
              control={<HotkeyBindingControl id={action.id} />}
            />
          ))}
          {group.id === "app" ? (
            <>
              <SettingItem
                title="Radial menu"
                description="Hold to open, move toward a section, release to go there."
                control={<FixedHotkeyKeys combos={[[isMacPlatform() ? "⌥" : "Alt"]]} />}
              />
              <SettingItem
                title="Close or go back"
                description="Closes the open dialog, menu, search, glance or player side panel."
                control={<FixedHotkeyKeys combos={[["Esc"]]} />}
              />
              <AppGlanceShortcutRows />
            </>
          ) : null}
          {group.id === "library" ? (
            <>
              <SettingItem
                title="Cancel a range of playlist videos"
                description="Click one video, then Shift-click another to cancel or bring back everything between."
                control={<FixedHotkeyKeys combos={[["Shift", "Click"]]} />}
              />
              <SettingItem
                title="Set a playlist's start video"
                description="In a playlist, drag a video by its number onto the cover and release."
                control={<FixedHotkeyKeys combos={[[MOUSE_DRAG]]} />}
              />
              <SettingItem
                title="Reorder music playlists"
                description="Drag a playlist above or below another in Your Library. Sort switches to Custom."
                control={<FixedHotkeyKeys combos={[[MOUSE_DRAG]]} />}
              />
              <SettingItem
                title="Merge music playlists"
                description="Drag a playlist onto the middle of another to combine them. You get a few seconds to undo."
                control={<FixedHotkeyKeys combos={[[MOUSE_DRAG]]} />}
              />
              <SettingItem
                title="Add an album, artist or playlist to a playlist"
                description="Drag its cover onto a playlist or Liked Songs, then add all the songs or pick some."
                control={<FixedHotkeyKeys combos={[[MOUSE_DRAG]]} />}
              />
              <SettingItem
                title="Like songs by dragging"
                description="In Music, drag songs onto Liked Songs in Your Library."
                control={<FixedHotkeyKeys combos={[[MOUSE_DRAG]]} />}
              />
              <SettingItem
                title="Make a playlist by dragging"
                description="Drag songs, an album, an artist or a playlist onto + or empty space in Your Library."
                control={<FixedHotkeyKeys combos={[[MOUSE_DRAG]]} />}
              />
              <SettingItem
                title="Move songs between playlists"
                description="Hold Alt while dragging songs onto another playlist to move them there. Your files stay put."
                control={<FixedHotkeyKeys combos={[[isMacPlatform() ? "⌥" : "Alt", MOUSE_DRAG]]} />}
              />
              <SettingItem
                title="Open a playlist while dragging"
                description="Hover dragged songs over a playlist to open it, then drop them right where you want."
                control={<FixedHotkeyKeys combos={[[MOUSE_DRAG]]} />}
              />
              <SettingItem
                title="Cancel a drag"
                description="Press Esc mid-drag to drop nothing. Any playlist the drag opened closes again."
                control={<FixedHotkeyKeys combos={[["Esc"]]} />}
              />
              <SettingItem
                title="Select several songs"
                description="Ctrl-click to pick songs one by one, Shift-click for a range, then drag them together."
                control={<FixedHotkeyKeys combos={[[isMacPlatform() ? "⌘" : "Ctrl", "Click"], ["Shift", "Click"]]} />}
              />
              <SettingItem
                title="Queue or play by dragging"
                description="Drop songs on the queue to play next or last, or on the player bar to play now."
                control={<FixedHotkeyKeys combos={[[MOUSE_DRAG]]} />}
              />
              <SettingItem
                title="Set a playlist's cover"
                description="Drop a song or an image file on a playlist's cover to use it."
                control={<FixedHotkeyKeys combos={[[MOUSE_DRAG]]} />}
              />
              <SettingItem
                title="Import from File Explorer"
                description="Drop files on a playlist to add them, or a folder to make a playlist named after it."
                control={<FixedHotkeyKeys combos={[[MOUSE_DRAG]]} />}
              />
              <LibraryGameShortcutRows />
            </>
          ) : null}
          {group.id === "player" ? (
            <>
              <SettingItem
                title="Seek to 10% through 90%"
                description="Number keys 1 to 9 jump to that tenth of the video."
                control={<FixedHotkeyKeys combos={[["1-9"]]} />}
              />
              <SettingItem
                title="Zoom paused frame"
                description="While paused, zooms up to 8x at the cursor. Playing resets it."
                control={<FixedHotkeyKeys combos={[["Ctrl", MOUSE_SCROLL]]} />}
              />
              <SettingItem
                title="Pan zoomed frame"
                description="Drag to move around while zoomed in."
                control={<FixedHotkeyKeys combos={[[MOUSE_DRAG]]} />}
              />
              <SettingItem
                title="Reset zoom"
                description="Back to 1x. Clicking the zoom badge does the same."
                control={<FixedHotkeyKeys combos={[["Esc"], [MOUSE_DOUBLE_CLICK]]} />}
              />
            </>
          ) : null}
          {group.id === "games" ? <GamesShortcutsRows /> : null}
        </SettingsSection>
      ))}
    </div>
  );
}
