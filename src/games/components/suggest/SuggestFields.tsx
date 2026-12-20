import { useId, type ReactNode } from "react";
import type { GuideOpenMode } from "../../lib/guides";
import { cn } from "@/lib/utils";
import { FIELD_CLASS } from "./fieldClass";

export function Field({
  label,
  hint,
  error,
  count,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  count?: [number, number];
  children: ReactNode | ((id: string) => ReactNode);
}) {
  const id = useId();
  const over = count ? count[0] > count[1] : false;
  return (
    <div className="mt-4 first:mt-0">
      <div className="mb-1.5 flex h-4 items-baseline gap-1.5 leading-none">
        <label htmlFor={id} className="text-[12px] font-semibold text-stone-400">
          {label}
        </label>
        {hint ? <span className="text-[12px] font-medium text-stone-600">{hint}</span> : null}
        {count && count[0] > count[1] * 0.75 ? (
          <span className={cn("ml-auto text-[11px] font-semibold tabular-nums", over ? "text-[#ff9a8f]" : "text-stone-600")}>
            {count[0]}/{count[1]}
          </span>
        ) : null}
      </div>
      {typeof children === "function" ? children(id) : children}
      {error && error.trim() ? <p className="mt-1.5 text-[12px] font-medium text-[#ff9a8f]">{error}</p> : null}
    </div>
  );
}

type TextInputProps = {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  placeholder: string;
  max: number;
  invalid?: boolean;
  multiline?: boolean;
};

export function TextInput({ id, value, onChange, onBlur, placeholder, max, invalid, multiline }: TextInputProps) {
  if (multiline) {
    return (
      <textarea
        id={id}
        rows={2}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[\r\n]+/g, " "))}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault();
        }}
        onBlur={onBlur}
        placeholder={placeholder}
        maxLength={max + 40}
        spellCheck={false}
        aria-invalid={invalid || undefined}
        className={cn(FIELD_CLASS, "h-auto resize-none py-2.5 leading-snug", invalid && "outline-[#ff9a8f]/70")}
      />
    );
  }
  return (
    <input
      id={id}
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      placeholder={placeholder}
      maxLength={max + 40}
      spellCheck={false}
      autoComplete="off"
      aria-invalid={invalid || undefined}
      className={cn(FIELD_CLASS, invalid && "outline-[#ff9a8f]/70")}
    />
  );
}

const OPEN_CHOICES: { value: GuideOpenMode; label: string; sub: string }[] = [
  { value: "glance", label: "Open inside RuForge", sub: "Best for quick lookups while you play" },
  { value: "browser", label: "Open in my browser", sub: "Best for sites you sign in to" },
];

export function OpenModeChoice({ value, onChange }: { value: GuideOpenMode; onChange: (v: GuideOpenMode) => void }) {
  return (
    <div role="radiogroup" aria-label="When someone clicks it" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {OPEN_CHOICES.map(({ value: v, label, sub }) => {
        const on = v === value;
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(v)}
            className={cn(
              "flex items-start gap-3 rounded-[12px] px-3.5 py-3 text-left outline-2 -outline-offset-2 transition-[background-color,outline-color] duration-150 active:scale-[0.99]",
              on
                ? "bg-[color:var(--rf-field)] outline-[color:color-mix(in_srgb,var(--accent),transparent_45%)]"
                : "bg-[color:var(--rf-well-raised)] outline-transparent hover:bg-[color:var(--rf-field)]",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                on ? "border-[color:var(--accent)]" : "border-stone-600",
              )}
            >
              {on ? <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--accent)]" /> : null}
            </span>
            <span className="min-w-0">
              <span className={cn("block text-[13px] font-bold", on ? "text-stone-50" : "text-stone-300")}>{label}</span>
              <span className="mt-0.5 block text-[12px] font-medium text-stone-500">{sub}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
