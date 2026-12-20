import { Switch } from "@/components/ui/Switch";

/** An optional extra, riding at the end of a stop's action row: a small switch and its name. */
export function SideQuest({ label, tooltip, checked, onChange, disabled }: {
  label: string;
  tooltip: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="rf-welcome-side" data-tooltip={tooltip}>
      <Switch size="sm" checked={checked} onChange={onChange} label={label} disabled={disabled} />
      {label}
    </div>
  );
}
