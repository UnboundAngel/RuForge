import { GamesShortcutsRows } from "@games";
import "../../styles/shortcuts-tab.css";
import { HOTKEY_ACTIONS, HOTKEY_GROUPS, isBindingCustomized, isHotkeyRebindable } from "../../lib/hotkeys";
import { resetAllHotkeys, useHotkeyOverrides } from "../../hooks/useHotkeys";
import { isDevCaptureEnabled } from "../../lib/devCaptureGate";
import { useRuforgeStore } from "../../store/ruforgeStore";
import { CaptureShortcutRows } from "../dev-captures/viewer/CaptureShortcutRows";
import { WAYLAND_SHORTCUT_NOTE, useWaylandSession } from "../../hooks/useWaylandSession";
import type { ReactNode } from "react";
import type { HotkeyGroup } from "../../lib/hotkeys";
import { askConfirm } from "../confirmApi";
import { FixedActionRows } from "./FixedActionRows";
import { AppGlanceShortcutRows, LibraryGameShortcutRows } from "./GamesGatedShortcutRows";
import { HotkeyBindingControl } from "./HotkeyBindingControl";
import { SettingItem, SettingsSection } from "./settingsChrome";
import { SettingsActionRow } from "./SettingsButton";
import { SettingsTabGroup } from "./tabs/SettingsTabGroup";

const GATED_ROWS: Partial<Record<HotkeyGroup, ReactNode>> = {
  app: <AppGlanceShortcutRows />,
  library: <LibraryGameShortcutRows />,
  games: <GamesShortcutsRows />,
};

export function ShortcutsTab() {
  const overrides = useHotkeyOverrides();
  const wayland = useWaylandSession();
  const captures = isDevCaptureEnabled(useRuforgeStore((s) => s.settings.showDebuggingSettings));
  const hasCustomBindings = HOTKEY_ACTIONS.some((a) => isBindingCustomized(a.id, overrides));
  return (
    <SettingsTabGroup tab="shortcuts" className="rf-shortcuts-tab">
      <SettingsSection title="Customize" keywords="keyboard shortcuts hotkeys keybinds">
        <SettingsActionRow
          title="Change a shortcut"
          description="Click a key, then press the new one. Esc cancels, Backspace clears. Faded keys are built in."
          action="Reset all"
          disabled={!hasCustomBindings}
          onAction={() =>
            void askConfirm({
              title: "Reset all shortcuts",
              message: "Every shortcut you changed goes back to its default key.",
              confirmLabel: "Reset",
              tone: "accent",
            }).then((ok) => ok && resetAllHotkeys())
          }
        />
      </SettingsSection>
      {HOTKEY_GROUPS.map((group) => (
        <SettingsSection
          key={group.id}
          title={group.label}
          keywords={`keyboard shortcuts hotkeys ${group.keywords}`}
          intro={wayland && group.id === "ghost" ? WAYLAND_SHORTCUT_NOTE : undefined}
        >
          {HOTKEY_ACTIONS.filter((a) => a.group === group.id && isHotkeyRebindable(a.id)).map((action) => (
            <SettingItem
              key={action.id}
              title={action.label}
              description={action.description}
              control={<HotkeyBindingControl id={action.id} />}
            />
          ))}
          <FixedActionRows group={group.id} />
          {GATED_ROWS[group.id]}
        </SettingsSection>
      ))}
      {captures ? <CaptureShortcutRows /> : null}
    </SettingsTabGroup>
  );
}
