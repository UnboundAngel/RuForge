import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { LIBRARY_SORT_LABELS, type LibraryFilter, type LibrarySort, type LibraryView } from "../musicLibrarySidebar";
import { menuAnchorPoint } from "../musicMenuPlacement";
import { MUSIC_ICON_HOVER } from "../musicNavStyles";
import { LibrarySortMenu } from "./LibrarySortMenu";
import { LIBRARY_SORT_MENU_WIDTH, LIBRARY_VIEW_ICONS } from "./sidebarTokens";
import "./libraryFilters.css";

const CHIP = cn(
  "rf-music-press-soft h-8 shrink-0 flex items-center rounded-full text-sm text-white bg-white/[0.07]",
  MUSIC_ICON_HOVER,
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
  view: LibraryView;
  onView: (view: LibraryView) => void;
  query: string;
  onQuery: (query: string) => void;
};

/** Filter chips, then "Search in Your Library" (expands from its icon) and the sort and view menu. */
export function LibraryHeader({ filter, onFilter, sort, onSort, view, onView, query, onQuery }: Props) {
  const ViewIcon = LIBRARY_VIEW_ICONS[view];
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
  const toggleSearch = () => {
    if (!searching) setSearchOpen(true);
    else if (query) searchRef.current?.focus();
    else {
      searchRef.current?.blur();
      setSearchOpen(false);
    }
  };

  return (
    <div className="rf-lib-tools flex flex-col">
      <div className="px-4 pb-2 shrink-0">
        <div className="rf-lib-filters" data-filter={filter ?? "none"}>
          {FILTERS.map((f) => {
            const hidden = Boolean(filter) && filter !== f.id;
            return (
              <button
                key={f.id}
                type="button"
                data-id={f.id}
                onClick={() => onFilter(filter === f.id ? null : f.id)}
                aria-pressed={filter === f.id}
                aria-hidden={hidden || undefined}
                tabIndex={hidden ? -1 : 0}
                className={cn(
                  "rf-lib-filter text-sm text-white",
                  filter === f.id
                    ? "bg-[color:var(--music-accent)] hover:bg-[color:var(--music-accent-hover)]"
                    : cn("bg-white/[0.07]", MUSIC_ICON_HOVER),
                  hidden && "pointer-events-none",
                )}
              >
                <span className="rf-lib-filter-label">{f.label}</span>
              </button>
            );
          })}
          <span className={cn("rf-lib-filter-x", !filter && "pointer-events-none")} data-shown={Boolean(filter)}>
            <button
              type="button"
              onClick={() => onFilter(null)}
              className={cn(CHIP, "w-8 px-0 justify-center text-white/80 hover:text-white")}
              aria-label="Clear filters"
              aria-hidden={!filter || undefined}
              tabIndex={filter ? 0 : -1}
            >
              <X size={16} />
            </button>
          </span>
        </div>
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
              // Taking focus on press would blur the input (closing the search) and replay the tooltip.
              onMouseDown={(e) => e.preventDefault()}
              onClick={toggleSearch}
              className={cn(
                "rf-music-tooltip-anchor rf-music-press w-8 h-8 shrink-0 flex items-center justify-center rounded-full",
                searching ? "text-white/70" : cn("text-white/60 hover:text-white", MUSIC_ICON_HOVER),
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
          onClick={(e) =>
            setSortAt(sortAt ? null : menuAnchorPoint(e.currentTarget, "end", LIBRARY_SORT_MENU_WIDTH))
          }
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
          <ViewIcon size={16} className="shrink-0" />
        </button>
      </div>

      <LibrarySortMenu
        at={sortAt}
        onClose={() => setSortAt(null)}
        sort={sort}
        onSort={onSort}
        view={view}
        onView={onView}
      />
    </div>
  );
}
