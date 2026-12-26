import type { ReactNode } from "react";
import { Copy } from "@/components/icons/blade/icons";
import { cn } from "@/lib/utils";
import { HoverMarqueeText } from "@/components/music/HoverMarqueeText";
import type { DetailRow } from "./systemCenterData";

export function SectionLabel({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2.5 flex min-h-7 items-center justify-between gap-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-500">{children}</p>
      {action}
    </div>
  );
}


export function PillButton({
  children,
  onClick,
  disabled,
  tone = "plain",
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  tone?: "plain" | "danger";
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[color:var(--rf-field-raised)] px-3.5 py-1.5 text-[12px] font-medium transition-[background-color,color,transform] duration-150 hover:bg-[color:var(--rf-field-hover)] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45",
        tone === "danger" ? "text-red-300 hover:text-red-200" : "text-stone-200",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function PrimaryButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[color:var(--accent)] px-4 py-2 text-[12px] font-semibold text-[color:var(--rf-on-accent)] transition-[filter,transform] duration-150 hover:brightness-105 active:scale-[0.97]"
    >
      {children}
    </button>
  );
}

/**
 * Label left, value right, a hairline between rows so long values in two columns still line up
 * by eye; each row copies its own value.
 */
export function CopyRows({
  rows,
  loaded = true,
  onCopy,
}: {
  rows: DetailRow[];
  loaded?: boolean;
  onCopy: (label: string, value: string) => void;
}) {
  return (
    <dl>
      {rows.map(([label, value]) => (
        <div
          key={label}
          className="group flex h-10 items-center gap-3 border-t border-white/[0.05] text-[12.5px] first:border-t-0"
        >
          <dt className="w-20 shrink-0 text-stone-500">{label}</dt>
          <dd className="min-w-0 flex-1">
            {value ? (
              <HoverMarqueeText text={value} slow className="text-stone-200" />
            ) : (
              <span className="text-stone-600">{loaded ? "Unknown" : "Reading"}</span>
            )}
          </dd>
          <button
            type="button"
            disabled={!value}
            onClick={() => value && onCopy(label, value)}
            aria-label={`Copy ${label}`}
            data-tooltip={`Copy ${label}`}
            className="grid size-7 shrink-0 place-items-center rounded-full text-stone-500 opacity-0 transition-[opacity,background-color,color] duration-150 hover:bg-[color:var(--rf-field-raised)] hover:text-stone-100 focus-visible:opacity-100 group-hover:opacity-100 disabled:hidden"
          >
            <Copy size={13} aria-hidden />
          </button>
        </div>
      ))}
    </dl>
  );
}
