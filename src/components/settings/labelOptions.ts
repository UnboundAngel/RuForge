import type { SelectOption } from "./SettingsSelect";

/** For selects whose options are their own labels. */
export function labelOptions(labels: readonly string[]): SelectOption<string>[] {
  return labels.map((l) => ({ value: l, label: l }));
}
