import { useContext } from "react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { SettingsTab } from "@/store/types";
import { SettingsSearchRootContext } from "../settingsChrome";

export function useSettingsSearching(): boolean {
  return useContext(SettingsSearchRootContext).trim().length > 0;
}

/** True while the tab's rows are on screen: it is the open tab, or a search lists every tab. */
export function useSettingsTabShown(tab: SettingsTab): boolean {
  const open = useRuforgeStore((s) => s.settingsTab === tab);
  return useSettingsSearching() || open;
}
