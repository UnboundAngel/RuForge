import { HOME_FILTERS, type HomeFilter } from "./homeFilters";

const FILTER_LABEL_WIDTH: Record<HomeFilter, number> = {
  all: 24,
  relax: 54,
  focus: 50,
};

const FILTER_MORPH_MS = "260ms";
const FILTER_MORPH_EASE = "cubic-bezier(0.4, 0, 0.2, 1)";

const FILTER_PILL_SHADOW =
  "0 1px 3px rgb(0 0 0 / 0.42), 0 0 0 1px rgb(255 255 255 / 0.07)";
const FILTER_PILL_SHADOW_COMPACT =
  "0 2px 6px rgb(0 0 0 / 0.48), 0 0 0 1px rgb(255 255 255 / 0.09)";
const FILTER_PILL_SHADOW_ACTIVE =
  "0 3px 10px rgb(0 0 0 / 0.55), 0 0 0 1px rgb(255 255 255 / 0.12)";

type HomeFilterPillProps = {
  filter: (typeof HOME_FILTERS)[number];
  isActive: boolean;
  compact: boolean;
  onSelect: () => void;
};

export function HomeFilterPill({ filter, isActive, compact, onSelect }: HomeFilterPillProps) {
  const Icon = filter.icon;
  const showLabel = isActive || filter.id === "all" || !compact;

  const pillShadow = compact
    ? isActive
      ? FILTER_PILL_SHADOW_ACTIVE
      : FILTER_PILL_SHADOW_COMPACT
    : FILTER_PILL_SHADOW;

  const style = isActive
    ? filter.id === "all"
      ? {
          background: "var(--music-text-primary)",
          color: "var(--music-bg)",
          boxShadow: pillShadow,
        }
      : {
          background: filter.accentBg,
          color: "#ffffff",
          boxShadow: pillShadow,
        }
    : compact
      ? {
          background: "#2c2c2c",
          color: filter.id === "all" ? "var(--music-text-secondary)" : filter.accent,
          boxShadow: pillShadow,
        }
      : {
          background: filter.accentBgMuted,
          color: filter.id === "all" ? "var(--music-text-secondary)" : filter.accent,
          boxShadow: pillShadow,
        };

  const morphStyle = {
    transition: `max-width ${FILTER_MORPH_MS} ${FILTER_MORPH_EASE}, opacity ${FILTER_MORPH_MS} ${FILTER_MORPH_EASE}, padding ${FILTER_MORPH_MS} ${FILTER_MORPH_EASE}`,
  } as const;

  if (!Icon) {
    return (
      <button
        type="button"
        onClick={onSelect}
        className="flex h-8 items-center rounded-full px-3.5 text-xs font-bold uppercase tracking-wider cursor-pointer border-0 shrink-0 transition-[background,color,box-shadow] duration-200"
        style={style}
        aria-pressed={isActive}
      >
        {filter.label}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex h-8 items-center rounded-full text-xs font-bold uppercase tracking-wider cursor-pointer border-0 overflow-hidden shrink-0 transition-[background,color,box-shadow] duration-200"
      style={style}
      aria-pressed={isActive}
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center">
        <Icon size={14} strokeWidth={2.25} />
      </span>
      <span
        className="overflow-hidden whitespace-nowrap block"
        style={{
          ...morphStyle,
          maxWidth: showLabel ? FILTER_LABEL_WIDTH[filter.id] : 0,
          opacity: showLabel ? 1 : 0,
          paddingRight: showLabel ? 14 : 0,
        }}
        aria-hidden={!showLabel}
      >
        {filter.label}
      </span>
    </button>
  );
}
