import { ChipRow, type Chip } from "../ChipRow";
import type { Scope } from "./searchIndex";

type Pick = Exclude<Scope, "all"> | "saved";

const CHIPS: Array<{ id: Exclude<Scope, "all">; label: string }> = [
  { id: "songs", label: "Songs" },
  { id: "videos", label: "Videos" },
  { id: "artists", label: "Artists" },
  { id: "albums", label: "Albums" },
];

type Props = {
  scope: Scope;
  savedOnly: boolean;
  onScope: (s: Scope) => void;
  onSaved: (on: boolean) => void;
};

/** Only shown once there is something to narrow. Tapping the lit chip again, or the X, goes back to everything. */
export function FilterChips({ scope, savedOnly, onScope, onSaved }: Props) {
  const chips: Chip<Pick>[] = [
    ...CHIPS.map((c) => ({ ...c, on: scope === c.id })),
    { id: "saved", label: "On this phone", on: savedOnly },
  ];
  return (
    <ChipRow
      chips={chips}
      label="Filter results"
      clearable={scope !== "all" || savedOnly}
      onPick={(id) => (id === "saved" ? onSaved(!savedOnly) : onScope(scope === id ? "all" : id))}
      onClear={() => {
        onScope("all");
        onSaved(false);
      }}
    />
  );
}
