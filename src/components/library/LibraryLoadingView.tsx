import { useEffect, useMemo, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { isAudioOnlyPath } from "@/mediaKind";
import type { MediaFile } from "@/types";
import { PageSwap } from "../motion/PageSwap";
import { SectionTitle } from "./LibraryHome";
import { startLibraryPriority, useLibraryPriority } from "./libraryPriority";
import type { MixedGridItem } from "./youtubeFeed";

const asItems = (files: MediaFile[]): MixedGridItem<MediaFile>[] => files.map((file) => ({ kind: "file", file }));

function StillLoadingLine() {
  return (
    <p className="mb-6 flex items-center gap-2 text-sm font-medium text-stone-400">
      <Loader2 className="animate-spin text-[color:var(--accent)]" size={14} />
      Content still loading...
    </p>
  );
}

/**
 * Stands in for the library while the first full scan runs: the priority files Rust built early,
 * or for a search, whatever of them matches plus one pick to watch in the meantime.
 */
export function LibraryLoadingView({
  searchQuery,
  hideAudio,
  renderGrid,
}: {
  searchQuery: string;
  hideAudio: boolean;
  renderGrid: (items: MixedGridItem<MediaFile>[], columns?: number) => ReactNode;
}) {
  useEffect(() => startLibraryPriority(), []);
  const priority = useLibraryPriority((s) => s.files);
  const files = useMemo(
    () => (hideAudio ? priority.filter((f) => !isAudioOnlyPath(f.path)) : priority),
    [priority, hideAudio],
  );
  const q = searchQuery.toLowerCase().trim();
  const matches = useMemo(
    () => (q ? files.filter((f) => f.name.toLowerCase().includes(q)) : files),
    [files, q],
  );

  const mode = !q ? (files.length ? "grid" : "spinner") : matches.length ? "matches" : "wait";

  return (
    <PageSwap swapKey={mode}>
      {mode === "spinner" ? (
        <div className="flex justify-center py-40">
          <Loader2 className="animate-spin text-[color:var(--accent)] opacity-20" size={60} />
        </div>
      ) : mode === "wait" ? (
        <div>
          <div className="space-y-2 py-16 text-center">
            <p className="text-sm font-medium text-stone-300">Content still loading...</p>
            <p className="text-xs font-medium text-stone-500">
              Your search runs again on its own when the scan finishes.
            </p>
          </div>
          {files[0] ? (
            <section>
              <SectionTitle>Watch this while you wait</SectionTitle>
              {renderGrid(asItems([files[0]]))}
            </section>
          ) : null}
        </div>
      ) : (
        <div>
          <StillLoadingLine />
          {renderGrid(asItems(matches))}
        </div>
      )}
    </PageSwap>
  );
}
