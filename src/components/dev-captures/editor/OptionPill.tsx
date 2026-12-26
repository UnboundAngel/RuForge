import type { ReactNode } from "react";
import { FadePresence } from "@/components/motion/PageSwap";

export const SWATCH_CLASS = "h-4 w-6 rounded-[4px] ring-1 ring-white/15";

type Option<T> = { id: T; label: string; swatch: ReactNode };
type Props<T> = {
  show: boolean;
  label: string;
  /** Shown before the options when the swatches alone do not say what they set. */
  title?: string;
  options: readonly Option<T>[];
  value: T;
  onPick(id: T): void;
};

/** Pick-one pill under the editor toolbar, for the tool in hand. */
export function OptionPill<T extends string>({ show, label, title, options, value, onPick }: Props<T>) {
  return (
    <FadePresence show={show} className="absolute right-0 top-full mt-2">
      <div role="group" aria-label={label} className="rf-capture-viewer-pill flex items-center gap-0.5 p-1">
        {title && <span className="pl-2.5 pr-1.5 text-[12px] font-medium text-stone-100">{title}</span>}
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={value === o.id}
            className="flex h-7 items-center gap-2 rounded-full pl-1.5 pr-3 text-[12px] font-medium text-[var(--text-muted)] transition-colors duration-150 hover:bg-white/[0.08] aria-pressed:bg-white/[0.16] aria-pressed:text-white"
            onClick={() => onPick(o.id)}
          >
            {o.swatch}
            {o.label}
          </button>
        ))}
      </div>
    </FadePresence>
  );
}
