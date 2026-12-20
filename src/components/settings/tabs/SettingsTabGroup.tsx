import type { ReactNode } from "react";
import type { SettingsTab } from "@/store/types";
import { cn } from "@/lib/utils";
import { useSettingsSearching } from "./useSettingsTabShown";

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
