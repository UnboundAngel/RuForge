import { X } from "./icons";

export type Chip<T extends string> = { id: T; label: string; on: boolean };

type Props<T extends string> = {
  chips: Chip<T>[];
  label: string;
  /** Shows the X in front that drops every filter at once. */
  clearable: boolean;
  onPick: (id: T) => void;
  onClear: () => void;
};

/** Spotify's filter row: the lit chip turns red. */
export function ChipRow<T extends string>({ chips, label, clearable, onPick, onClear }: Props<T>) {
  return (
    <div className="ph-fc" role="toolbar" aria-label={label}>
      {clearable ? (
        <button type="button" className="ph-fc-chip ph-fc-x" aria-label="Clear filters" onClick={onClear}>
          <X size={16} strokeWidth={2.5} />
        </button>
      ) : null}
      {chips.map((c) => (
        <button
          key={c.id}
          type="button"
          aria-pressed={c.on}
          className={`ph-fc-chip${c.on ? " ph-fc-chip--on" : ""}`}
          onClick={() => onPick(c.id)}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}
