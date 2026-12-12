import { useContext, type ReactNode } from "react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { SettingsTab } from "@/store/types";
import { cn } from "@/lib/utils";
import { SettingsSearchRootContext } from "../settingsChrome";

function useSettingsSearching(): boolean {
  return useContext(SettingsSearchRootContext).trim().length > 0;
}

/** True while the tab's rows are on screen: it is the open tab, or a search lists every tab. */
export function useSettingsTabShown(tab: SettingsTab): boolean {
  const open = useRuforgeStore((s) => s.settingsTab === tab);
  return useSettingsSearching() || open;
}

const TAB_LABELS: Record<SettingsTab, string> = {
  general: "General",
  downloads: "Downloads",
  playback: "Playback",
  appearance: "Appearance",
  shortcuts: "Keyboard shortcuts",
  advanced: "Advanced",
  debugging: "Debugging",
};

/** One tab's sections; while searching, every tab shows under its own heading. */
export function SettingsTabGroup({
  tab,
  className,
  children,
}: {
  tab: SettingsTab;
  className?: string;
  children: ReactNode;
}) {
  const searching = useSettingsSearching();
  return (
    <div className={cn("flex flex-col", className, searching && "rf-settings-search-group")}>
      {searching ? <h3 className="rf-settings-search-group-title">{TAB_LABELS[tab]}</h3> : null}
      {children}
    </div>
  );
}
