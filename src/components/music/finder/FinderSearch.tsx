import { AnimatePresence, motion } from "framer-motion";
import { Check, Music, Search, X } from "@/components/icons/blade/icons";
import { localThumbSrc } from "@/lib/localImageSrc";
import { bestCoverPath } from "@/mediaKind";
import { cn } from "@/lib/utils";
import type { MediaFile } from "@/types";
import { trackArtistLabel } from "../musicPlaylists";
import type { ShelfItem } from "../musicShelfFollowUps";
import { CardShelf } from "../MusicRecommendedShelf";
import { MusicHiddenRecommendationsButton } from "../MusicHiddenRecommendationsButton";

const EASE = [0.22, 1, 0.36, 1] as const;

type FinderSearchProps = {
  query: string;
  onQueryChange: (query: string) => void;
  results: MediaFile[];
  recommendedItems: ShelfItem[];
  prominent: boolean;
  autoFocus: boolean;
  onClose: () => void;
  inPlaylist: (path: string) => boolean;
  onAdd: (file: MediaFile) => void;
  onHide: (item: ShelfItem, scope: "song" | "artist") => void;
};

/** The "Let's find something" search state of the finder; the caller owns the fade wrapper. */
export function FinderSearch({
  query,
  onQueryChange,
  results,
  recommendedItems,
  prominent,
  autoFocus,
  onClose,
  inPlaylist,
  onAdd,
  onHide,
}: FinderSearchProps) {
  return (
    <>
      <div className="flex items-start justify-between gap-4 px-4">
        <h2 className="text-2xl font-bold tracking-tight text-white">Let's find something for your playlist</h2>
        {!prominent && (
          <button
            type="button"
            onClick={onClose}
            className="rf-music-press rf-music-tooltip-anchor w-9 h-9 shrink-0 flex items-center justify-center rounded-full text-white/60 hover:text-white hover:bg-[color-mix(in_srgb,var(--music-accent)_22%,#1f1f1f)]"
            aria-label="Back to recommendations"
            data-tooltip="Back to recommendations"
          >
            <X size={20} />
          </button>
        )}
      </div>

      <label className="group/find mx-4 mt-4 flex items-center gap-2 h-10 max-w-[380px] px-3 rounded-md bg-white/[0.07] text-white/50 transition-[background-color,box-shadow] duration-200 hover:bg-white/[0.1] focus-within:bg-white/[0.1] focus-within:ring-2 focus-within:ring-[color:var(--music-accent)]">
        <Search
          size={18}
          className="shrink-0 transition-colors group-focus-within/find:text-[color:var(--music-accent)]"
          aria-hidden
        />
        <input
          value={query}
          autoFocus={autoFocus}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && !prominent) onClose();
          }}
          placeholder="Search your library for songs"
          aria-label="Search your library for songs"
          className="min-w-0 flex-1 bg-transparent border-0 outline-none text-sm text-white placeholder:text-white/50 caret-[color:var(--music-accent)]"
        />
        <AnimatePresence>
          {query && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6 }}
              transition={{ duration: 0.15 }}
              onClick={() => onQueryChange("")}
              className="shrink-0 text-white/60 hover:text-white"
              aria-label="Clear search"
            >
              <X size={16} />
            </motion.button>
          )}
        </AnimatePresence>
      </label>

      {query.trim() ? (
        results.length === 0 ? (
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="px-4 mt-6 text-sm text-white/50">
            Nothing in your library matches &ldquo;{query.trim()}
            &rdquo;.
          </motion.p>
        ) : (
          <TrackList key={query.trim()} className="mt-4" tracks={results} inPlaylist={inPlaylist} onAdd={onAdd} />
        )
      ) : prominent && recommendedItems.length > 0 ? (
        <div className="mt-8">
          <CardShelf
            title="Recommended"
            subtitle="Based on your library"
            items={recommendedItems}
            onAdd={onAdd}
            onHide={onHide}
            actions={<MusicHiddenRecommendationsButton />}
          />
        </div>
      ) : null}
    </>
  );
}

function TrackList({
  tracks,
  inPlaylist,
  onAdd,
  className,
}: {
  tracks: MediaFile[];
  inPlaylist: (path: string) => boolean;
  onAdd: (file: MediaFile) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col", className)}>
      <AnimatePresence initial={true}>
        {tracks.map((file, i) => (
          <FinderRow key={file.path} index={i} file={file} added={inPlaylist(file.path)} onAdd={() => onAdd(file)} />
        ))}
      </AnimatePresence>
    </div>
  );
}

function FinderRow({ file, index, added, onAdd }: { file: MediaFile; index: number; added: boolean; onAdd: () => void }) {
  const cover = bestCoverPath(file);
  const artist = trackArtistLabel(file);
  return (
    <motion.div
      initial={{ opacity: 0, y: 8, height: 56 }}
      animate={{
        opacity: 1,
        y: 0,
        height: 56,
        transition: {
          duration: 0.28,
          ease: EASE,
          delay: Math.min(index, 12) * 0.03,
        },
      }}
      // Collapse instead of a layout animation: adding a song grows the tracklist above, which shifts this whole section.
      exit={{
        opacity: 0,
        x: 24,
        height: 0,
        transition: { duration: 0.24, ease: EASE },
      }}
      className="group/row grid items-center gap-4 overflow-hidden px-4 rounded-md transition-colors hover:bg-white/[0.07] grid-cols-[minmax(0,4fr)_auto] @lg:grid-cols-[minmax(0,4fr)_minmax(0,2fr)_minmax(120px,1fr)] @3xl:grid-cols-[minmax(0,4fr)_minmax(0,2fr)_minmax(0,1.3fr)_minmax(120px,1fr)]"
    >
      <div className="flex items-center gap-3 min-w-0">
        {cover ? (
          <img src={localThumbSrc(cover)} alt="" className="w-10 h-10 shrink-0 object-cover rounded" />
        ) : (
          <div className="w-10 h-10 shrink-0 flex items-center justify-center rounded bg-white/[0.07] text-white/40">
            <Music size={16} />
          </div>
        )}
        <div className="min-w-0">
          <div className="text-base truncate text-white">{file.name}</div>
          {artist && (
            <div className="text-sm truncate text-white/60 group-hover/row:text-white/80 transition-colors">{artist}</div>
          )}
        </div>
      </div>
      <div className="hidden @lg:block min-w-0 text-sm truncate text-white/60 group-hover/row:text-white/80 transition-colors">
        {file.album?.trim() || ""}
      </div>
      <div className="hidden @3xl:block" aria-hidden />
      <div className="flex justify-end">
        <AnimatePresence mode="wait" initial={false}>
          {added ? (
            <motion.span
              key="added"
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex items-center justify-center gap-1 w-[76px] h-8 text-sm font-bold text-[color:var(--music-accent)]"
            >
              <Check size={15} /> Added
            </motion.span>
          ) : (
            <motion.button
              key="add"
              type="button"
              exit={{ opacity: 0, scale: 0.7, transition: { duration: 0.12 } }}
              onClick={onAdd}
              className="rf-music-press w-[76px] h-8 rounded-full text-sm font-bold border border-white/40 text-white hover:border-[color:var(--music-accent)] hover:bg-[color-mix(in_srgb,var(--music-accent)_18%,transparent)]"
              aria-label={`Add ${file.name} to this playlist`}
            >
              Add
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
