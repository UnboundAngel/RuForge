import { motion } from "motion/react";
import { useAppLogo } from "@/lib/appLogo";
import type { MediaFile, GalleryEntry, PlaylistCollection } from "@/types";
import { MediaStripCard } from "./MediaStripCard";
import { groupEntriesByDate } from "./groupEntriesByDate";

export function MiniLibraryBrowse({
  videoLibraryEntries,
  onSelect,
}: {
  videoLibraryEntries: GalleryEntry[];
  onSelect: (file: MediaFile) => void;
}) {
  const logo = useAppLogo();
  return (
    <motion.div className="w-full h-full overflow-y-auto overflow-x-hidden pt-16 pb-12 px-6 pointer-events-auto bg-stone-950/50 rounded-3xl rf-scrollbar">
      <div className="mb-4">
        <h2 className="mb-5 text-[20px] font-bold tracking-tight text-stone-100">Video library</h2>

        {videoLibraryEntries.length > 0 ? (
          <div className="space-y-7">
            {Object.entries(groupEntriesByDate(videoLibraryEntries)).map(([date, entries]) => (
              <div key={date} className="space-y-3">
                <h3 className="px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-500">{date}</h3>
                <div className="grid grid-cols-2 gap-x-3 gap-y-4">
                  {entries.map((entry) => {
                    const isPlaylist = entry.kind === "playlist";
                    const file = isPlaylist ? (entry as PlaylistCollection).items[0] : (entry as MediaFile);
                    if (!file) return null;
                    return (
                      <MediaStripCard
                        key={entry.path}
                        fluid
                        title={(isPlaylist ? (entry as PlaylistCollection).title : file.name).replace(/\.[^/.]+$/, "")}
                        poster={
                          isPlaylist
                            ? ((entry as PlaylistCollection).stackThumbnailPath || file.thumbnailPath || file.ruforgePosterPath)
                            : (file.thumbnailPath ?? file.ruforgePosterPath)
                        }
                        playlistCount={isPlaylist ? (entry as PlaylistCollection).itemCount : null}
                        file={file}
                        active={false}
                        onSelect={onSelect}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-20 opacity-20">
            <img src={logo} className="w-16 h-16 grayscale mb-4" alt="" />
            <p className="text-[9px] text-stone-500 font-black uppercase tracking-[0.3em]">No Media Found</p>
          </div>
        )}
      </div>
    </motion.div>
  );
}
