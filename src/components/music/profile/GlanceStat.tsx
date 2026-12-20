import { cn } from "@/lib/utils";

type GlanceStatProps = {
  label: string;
  value: string;
  hint?: string;
  labelTone?: string;
  loading?: boolean;
  onClick?: () => void;
};

export function StatPulse({ className }: { className: string }) {
  return (
    <span
      className={cn("inline-block animate-pulse rounded-md", className)}
      style={{ background: "rgba(255,255,255,0.1)" }}
      aria-hidden
    />
  );
}

export function GlanceStat({ label, value, hint, labelTone, loading, onClick }: GlanceStatProps) {
  const Tag = onClick && !loading ? "button" : "div";
  return (
    <Tag
      type={onClick && !loading ? "button" : undefined}
      onClick={loading ? undefined : onClick}
      className={cn(
        "flex flex-col items-center justify-center text-center gap-2.5 px-3 py-5 sm:px-4 sm:py-6 min-w-0 w-full rounded-[16px] transition-[background,transform] duration-150",
        onClick && !loading && "hover:bg-white/[0.05] active:scale-[0.99] cursor-pointer",
      )}
      style={{
        background: onClick && !loading
          ? "color-mix(in srgb, var(--music-accent) 5%, var(--music-surface-raised) 95%)"
          : "color-mix(in srgb, var(--music-surface-raised) 72%, transparent)",
      }}
      aria-busy={loading || undefined}
    >
      <span
        className="text-[11px] font-bold uppercase tracking-[0.14em] leading-none"
        style={{ color: labelTone ?? "var(--music-text-muted)" }}
      >
        {label}
      </span>
      {loading ? (
        <StatPulse className="h-7 w-16 sm:w-20" />
      ) : (
        <span
          className="text-2xl sm:text-[1.75rem] font-bold tabular-nums tracking-tight leading-none"
          style={{ color: "var(--music-text-primary)" }}
        >
          {value}
        </span>
      )}
      <span
        className="text-xs leading-snug min-h-[1rem] max-w-[10rem] flex items-center justify-center"
        style={{ color: "var(--music-text-muted)" }}
      >
        {loading ? <StatPulse className="h-3 w-14" /> : (hint ?? " ")}
      </span>
    </Tag>
  );
}
