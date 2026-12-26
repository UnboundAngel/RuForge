import { useEffect, type RefObject } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Search } from "@/components/icons/blade/icons";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { RecentlyDeletedIcon } from "@/components/icons/blade/BladeNextIcons";
import { listRecentlyDeleted, setRecentlyDeletedCount, useRecentlyDeletedCount } from "@/lib/recentlyDeleted";

interface GallerySearchBulgeProps {
  searchInputRef: RefObject<HTMLInputElement | null>;
  onOpenRecentlyDeleted: () => void;
}

export function GallerySearchBulge({ searchInputRef, onOpenRecentlyDeleted }: GallerySearchBulgeProps) {
  const isSearchExpanded = useRuforgeStore((s) => s.isSearchExpanded);
  const setIsSearchExpanded = useRuforgeStore((s) => s.setIsSearchExpanded);
  const searchValue = useRuforgeStore((s) => s.searchValue);
  const setSearchValue = useRuforgeStore((s) => s.setSearchValue);
  const deletedCount = useRecentlyDeletedCount((s) => s.count);

  useEffect(() => {
    if (useRecentlyDeletedCount.getState().count !== null) return;
    listRecentlyDeleted()
      .then((list) => setRecentlyDeletedCount(list.length))
      .catch(console.error);
  }, []);

  return (
    <div className="absolute right-6 top-0 z-20 flex h-[var(--rf-tab-strip-h)] pointer-events-none">
      <div
        className="relative flex h-[var(--rf-tab-strip-h)] bg-[color:var(--rf-bezel)] rounded-b-[28px] px-[15px] items-end pb-1 justify-end pointer-events-auto"
        style={{
          clipPath: "inset(var(--rf-titlebar-h) -100px -100px -100px)",
        }}
      >
        <div className="absolute left-[-16px] top-[var(--rf-titlebar-h)] w-[16px] h-[16px] text-[color:var(--rf-bezel)] pointer-events-none">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M16 0H0C8.83656 0 16 7.16344 16 16V0Z" fill="currentColor" /></svg>
        </div>
        <div className="absolute right-[-16px] top-[var(--rf-titlebar-h)] w-[16px] h-[16px] text-[color:var(--rf-bezel)] pointer-events-none">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M0 0V16C0 7.16344 7.16344 0 16 0H0Z" fill="currentColor" /></svg>
        </div>

        <div className="flex items-center gap-0.5 h-[34px] flex-shrink-0">
          <AnimatePresence>
            {isSearchExpanded && (
              <motion.div
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: 240, opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                className="overflow-hidden h-[34px] flex items-center relative z-10 flex-shrink-0"
              >
                <div className="w-[240px] pr-5">
                  <input
                    ref={searchInputRef}
                    className="w-full bg-black/20 border border-stone-50/5 rounded-full px-4 py-1.5 text-xs text-stone-50 placeholder-stone-500 outline-none focus:border-[color-mix(in_srgb,var(--accent),transparent_50%)] transition-colors"
                    placeholder="Search library..."
                    value={searchValue}
                    onChange={(e) => setSearchValue(e.target.value)}
                    onBlur={(e) => {
                      if (e.relatedTarget?.id === "search-toggle-btn") return;
                      if (!e.target.value) setIsSearchExpanded(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") setIsSearchExpanded(false);
                    }}
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <button
            id="search-toggle-btn"
            onClick={() => setIsSearchExpanded((p) => !p)}
            aria-label="Search library"
            data-tooltip="Search"
            className={`relative z-10 flex h-[34px] w-[34px] flex-shrink-0 items-center justify-center transition-colors ${isSearchExpanded ? "text-stone-50" : "text-stone-400 hover:text-stone-50"}`}
          >
            <Search size={16} />
          </button>
          <button
            type="button"
            id="recently-deleted-btn"
            onClick={onOpenRecentlyDeleted}
            className="relative z-10 flex h-[34px] w-[34px] flex-shrink-0 items-center justify-center text-stone-400 transition-colors hover:text-stone-50"
            aria-label="Recently deleted"
            data-tooltip="Recently deleted"
          >
            {/* Remounts on the first load, so a bin that was already full does not play a drop. */}
            <RecentlyDeletedIcon key={String(deletedCount === null)} count={deletedCount ?? 0} size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
