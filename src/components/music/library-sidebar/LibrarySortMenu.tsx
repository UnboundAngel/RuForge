import { useState } from "react";
import { ArrowDownAZ, Check, ListOrdered, type IconType } from "@/components/icons/blade/icons";
import { RecentIcon } from "@/components/icons/blade/BladeNextIcons";
import { cn } from "@/lib/utils";
import { LIBRARY_SORT_MENU_WIDTH, LIBRARY_VIEW_ICONS } from "./sidebarTokens";
import { MusicFloatingMenu } from "../musicMenuUi";
import {
  LIBRARY_SORT_LABELS,
  LIBRARY_VIEW_LABELS,
  type LibrarySort,
  type LibraryView,
} from "../musicLibrarySidebar";

const SORTS: LibrarySort[] = ["recents", "alphabetical", "custom"];
const SORT_ICONS: Record<Exclude<LibrarySort, "recents">, IconType> = {
  alphabetical: ArrowDownAZ,
  custom: ListOrdered,
};

const VIEWS: LibraryView[] = ["list", "compact", "wall", "banners"];
const HEADING = "px-3 pt-2 pb-1.5 text-[12px] font-semibold text-white/55";

type Props = {
  at: { x: number; y: number } | null;
  onClose: () => void;
  sort: LibrarySort;
  onSort: (sort: LibrarySort) => void;
  view: LibraryView;
  onView: (view: LibraryView) => void;
};

/**
 * Spotify's layout for the library sort menu: Sort by rows, a hairline, then View as with the
 * layouts in a sunken well. Bigger, brighter rows than the stock menu kit; the pick is red, not lit.
 */
export function LibrarySortMenu({ at, onClose, sort, onSort, view, onView }: Props) {
  const [hoverView, setHoverView] = useState<LibraryView | null>(null);

  return (
    <MusicFloatingMenu
      open={at != null}
      x={at?.x ?? 0}
      y={at?.y ?? 0}
      onClose={onClose}
      ariaLabel="Sort and view Your Library"
      width={LIBRARY_SORT_MENU_WIDTH}
    >
      <section role="group" aria-label="Sort by" className="flex flex-col">
        <p className={HEADING}>Sort by</p>
        {SORTS.map((key) => {
          const Icon = key === "recents" ? null : SORT_ICONS[key];
          const on = key === sort;
          const tint = cn("shrink-0", on ? "" : "text-white/60");
          return (
            <button
              key={key}
              type="button"
              role="menuitemradio"
              aria-checked={on}
              onClick={() => {
                onSort(key);
                onClose();
              }}
              className={cn(
                "flex items-center gap-3 w-full h-10 px-3 rounded-lg text-left text-[14px] transition-colors duration-150",
                on
                  ? "text-[color:var(--music-accent)] font-semibold"
                  : "text-white/90 hover:text-white hover:bg-white/[0.07]",
              )}
            >
              {Icon ? (
                <Icon size={17} className={tint} />
              ) : (
                <span className={cn("flex", tint)}>
                  <RecentIcon selected={on} size={17} />
                </span>
              )}
              <span className="min-w-0 flex-1 truncate">{LIBRARY_SORT_LABELS[key]}</span>
              {on && <Check size={17} className="shrink-0" />}
            </button>
          );
        })}
      </section>

      <div className="mx-2 my-1.5 h-px bg-white/[0.08]" aria-hidden />

      <section role="group" aria-label="View as" className="flex flex-col pb-1">
        <p className={cn(HEADING, "flex items-baseline justify-between gap-2")}>
          <span>View as</span>
          <span className="truncate font-normal text-white/45">{LIBRARY_VIEW_LABELS[hoverView ?? view]}</span>
        </p>
        <div
          className="mx-2 mb-1 grid grid-cols-4 gap-1 rounded-[10px] bg-black/50 p-1 shadow-[inset_0_2px_6px_rgba(0,0,0,0.65)]"
          onMouseLeave={() => setHoverView(null)}
        >
          {VIEWS.map((key) => {
            const Icon = LIBRARY_VIEW_ICONS[key];
            const on = key === view;
            return (
              <button
                key={key}
                type="button"
                role="menuitemradio"
                aria-checked={on}
                aria-label={LIBRARY_VIEW_LABELS[key]}
                onMouseEnter={() => setHoverView(key)}
                onFocus={() => setHoverView(key)}
                onClick={() => onView(key)}
                className={cn(
                  "rf-music-press flex h-10 items-center justify-center rounded-[7px] transition-[color,background-color] duration-200",
                  on
                    ? "bg-white/[0.09] text-[color:var(--music-accent)]"
                    : "text-white/60 hover:text-white hover:bg-white/[0.05]",
                )}
              >
                <Icon size={18} />
              </button>
            );
          })}
        </div>
      </section>
    </MusicFloatingMenu>
  );
}
