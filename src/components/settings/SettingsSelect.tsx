import { useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { MUSIC_MENU_TONES, MusicFloatingMenu, MusicMenuRow } from "@/components/music/musicMenuUi";
import { SettingsMenuButton, type SettingsMenuAt } from "./SettingsMenuButton";

export type SelectOption<T> = { value: T; label: string; icon?: ReactNode };

const TONE = MUSIC_MENU_TONES.playback;

/** The Settings dropdown: a SettingsMenuButton that opens the house menu, sized to its options. */
export function SettingsSelect<T extends string | number>({
  value,
  options,
  onChange,
  ariaLabel,
  align = "end",
  fallbackLabel,
  className,
}: {
  value: T;
  options: readonly SelectOption<T>[];
  onChange: (next: T) => void;
  ariaLabel: string;
  /** Trigger text when a stored value matches no option (older or hand-edited settings). */
  fallbackLabel?: string;
  /** `end` for row controls on the right, `start` for controls that sit on the left. */
  align?: "start" | "end";
  className?: string;
}) {
  const [at, setAt] = useState<SettingsMenuAt | null>(null);
  const close = () => setAt(null);
  const current = options.find((o) => o.value === value);
  const shown = current?.label ?? fallbackLabel ?? "";
  const check = <Check size={13} strokeWidth={2.5} className="shrink-0 text-[color:var(--rf-menu-accent)]" />;

  return (
    <>
      <SettingsMenuButton at={at} onAt={setAt} align={align} ariaLabel={`${ariaLabel}: ${shown}`} className={className}>
        {current?.icon ? <span className="shrink-0 text-stone-400">{current.icon}</span> : null}
        {shown}
      </SettingsMenuButton>
      <MusicFloatingMenu
        open={at != null}
        x={at?.x ?? 0}
        y={at?.y ?? 0}
        onClose={close}
        ariaLabel={ariaLabel}
        placement="anchor"
        theme="library"
        accent={at?.accent}
        width="fit"
        minWidth={at?.minWidth}
        anchorEdge={align}
      >
        {options.map((o) => {
          const on = o.value === value;
          return (
            <MusicMenuRow
              key={String(o.value)}
              tone={TONE}
              icon={o.icon}
              label={o.label}
              active={on}
              trailing={on ? check : <span className="w-[13px] shrink-0" aria-hidden />}
              onClick={() => {
                close();
                if (!on) onChange(o.value);
              }}
            />
          );
        })}
      </MusicFloatingMenu>
    </>
  );
}

/** For selects whose options are their own labels. */
export function labelOptions(labels: readonly string[]): SelectOption<string>[] {
  return labels.map((l) => ({ value: l, label: l }));
}
