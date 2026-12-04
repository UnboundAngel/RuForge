import { useEffect, useRef, useState } from "react";
import { ArrowDownAZ, Check, Clock, List, ListOrdered, Search, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  MUSIC_MENU_ICON_SIZE,
  MUSIC_MENU_TONES,
  MUSIC_MENU_WIDTH,
  MusicFloatingMenu,
  MusicMenuRow,
  MusicMenuSection,
} from "../musicMenuUi";
import { LIBRARY_SORT_LABELS, type LibraryFilter, type LibrarySort } from "../musicLibrarySidebar";
import { MUSIC_RED_HOVER } from "../musicNavStyles";

const SORTS: LibrarySort[] = ["recents", "alphabetical", "custom"];
const SORT_ICONS: Record<LibrarySort, LucideIcon> = {
  recents: Clock,
  alphabetical: ArrowDownAZ,
  custom: ListOrdered,
};

const CHIP = cn(
  "rf-music-press-soft h-8 shrink-0 flex items-center rounded-full text-sm text-white bg-white/[0.07]",
  MUSIC_RED_HOVER,
);
const FILTERS: { id: Exclude<LibraryFilter, null>; label: string }[] = [
  { id: "playlists", label: "Playlists" },
  { id: "artists", label: "Artists" },
];

type Props = {
  filter: LibraryFilter;
  onFilter: (filter: LibraryFilter) => void;
  sort: LibrarySort;
  onSort: (sort: LibrarySort) => void;
  query: string;
  onQuery: (query: string) => void;
};

/** Filter chips, then "Search in Your Library" (expands from its icon) and the sort menu. */
export function LibraryHeader({ filter, onFilter, sort, onSort, query, onQuery }: Props) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [sortAt, setSortAt] = useState<{ x: number; y: number } | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);

  const searching = searchOpen || Boolean(query);
  const closeSearch = () => {
    onQuery("");
    setSearchOpen(false);
  };

  return (
    <>
      <div className="flex items-center gap-2 px-4 pb-2 shrink-0">
        {filter && (
          <button
            type="button"
            onClick={() => onFilter(null)}
            className={cn(CHIP, "w-8 px-0 justify-center text-white/80 hover:text-white")}
            aria-label="Clear filters"
          >
            <X size={16} />
          </button>
        )}
        {FILTERS.filter((f) => !filter || f.id === filter).map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => onFilter(filter === f.id ? null : f.id)}
            aria-pressed={filter === f.id}
            className={cn(
              CHIP,
              "px-3",
              filter === f.id && "bg-[color:var(--music-accent)] text-white hover:bg-[color:var(--music-accent-hover)]",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2 pl-2 pr-4 pb-1 shrink-0">
        <div className="flex-1 min-w-0">
          <div
            className={cn(
              "flex items-center h-8 rounded-md overflow-hidden transition-[width,background-color] duration-300 ease-out",
              searching ? "w-full bg-white/[0.08]" : "w-8 bg-transparent",
            )}
          >
            <button
              type="button"
              onClick={() => (searching ? searchRef.current?.focus() : setSearchOpen(true))}
              className={cn(
                "rf-music-tooltip-anchor rf-music-press w-8 h-8 shrink-0 flex items-center justify-center rounded-full",
                searching ? "text-white/70" : cn("text-white/60 hover:text-white", MUSIC_RED_HOVER),
              )}
              aria-label="Search in Your Library"
              data-tooltip={searching ? undefined : "Search in Your Library"}
              tabIndex={searching ? -1 : 0}
            >
              <Search size={16} />
            </button>
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              onBlur={() => {
                if (!query) setSearchOpen(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") closeSearch();
              }}
              placeholder="Search in Your Library"
              aria-label="Search in Your Library"
              tabIndex={searching ? 0 : -1}
              className={cn(
                "min-w-0 flex-1 bg-transparent text-sm text-white placeholder:text-white/50 outline-none caret-[color:var(--music-accent)] transition-opacity duration-200",
                searching ? "opacity-100 delay-100" : "opacity-0 pointer-events-none",
              )}
            />
            {query && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onQuery("");
                  searchRef.current?.focus();
                }}
                className="rf-music-press w-7 h-7 mr-0.5 shrink-0 flex items-center justify-center rounded-full text-white/60 hover:text-white"
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setSortAt(sortAt ? null : { x: r.right - MUSIC_MENU_WIDTH, y: r.bottom + 6 });
          }}
          className={cn(
            "rf-music-tooltip-anchor rf-music-press-soft shrink-0 flex items-center h-8 pl-2 text-sm text-white/70 hover:text-white",
            sortAt && "text-[color:var(--music-accent)] hover:text-[color:var(--music-accent)]",
          )}
          aria-label={`Sort by ${LIBRARY_SORT_LABELS[sort]}`}
          data-tooltip={searching ? `Sort by ${LIBRARY_SORT_LABELS[sort]}` : undefined}
        >
          <span
            className={cn(
              "overflow-hidden whitespace-nowrap transition-[max-width,opacity,margin] duration-300 ease-out",
              searching ? "max-w-0 opacity-0 mr-0" : "max-w-[120px] opacity-100 mr-1.5",
            )}
          >
            {LIBRARY_SORT_LABELS[sort]}
          </span>
          <List size={16} className="shrink-0" />
        </button>
      </div>

      <MusicFloatingMenu
        open={sortAt != null}
        x={sortAt?.x ?? 0}
        y={sortAt?.y ?? 0}
        onClose={() => setSortAt(null)}
        ariaLabel="Sort Your Library"
      >
        <MusicMenuSection label="Sort by" tone={MUSIC_MENU_TONES.playback}>
          {SORTS.map((key) => {
            const SortIcon = SORT_ICONS[key];
            return (
              <MusicMenuRow
                key={key}
                tone={MUSIC_MENU_TONES.playback}
                icon={<SortIcon size={MUSIC_MENU_ICON_SIZE} />}
                label={LIBRARY_SORT_LABELS[key]}
                active={key === sort}
                onClick={() => {
                  onSort(key);
                  setSortAt(null);
                }}
                trailing={key === sort ? <Check size={14} className="shrink-0 text-[color:var(--music-accent)]" /> : undefined}
              />
            );
          })}
        </MusicMenuSection>
      </MusicFloatingMenu>
    </>
  );
}
