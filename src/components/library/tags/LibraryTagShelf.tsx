import { useMemo } from "react";
import { EyeOff } from "lucide-react";
import { EdgeSquishScroll } from "@/components/ui/EdgeSquishScroll";
import { HoverMarqueeText } from "@/components/music/HoverMarqueeText";
import { useLibraryTags } from "@/lib/libraryTagsStore";
import type { LibraryTag, LibraryTagsState } from "@/lib/libraryTags";
import { SectionTitle } from "../LibraryHome";
import { TagGlyph, TagTint } from "./TagChips";
import { openTag } from "./openTag";
import { useAllTags } from "./useVideoTags";
import { useTagDropZone } from "./videoTagDrag";
import { cn } from "@/lib/utils";

function countByTag(videos: LibraryTagsState["videos"]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const refs of Object.values(videos)) {
    for (const r of refs) counts.set(r.tagId, (counts.get(r.tagId) ?? 0) + 1);
  }
  return counts;
}

/**
 * Plain tags as places to go. Hidden tags lead the row: this is where their videos live once
 * they leave the main grid.
 */
export function LibraryTagShelf() {
  const tags = useAllTags();
  const videos = useLibraryTags((s) => s.videos);
  const counts = useMemo(() => countByTag(videos), [videos]);
  const shown = useMemo(
    () =>
      tags
        .filter((t) => t.kind === "plain" && (t.hidden || (counts.get(t.id) ?? 0) > 0))
        .sort((a, b) => Number(b.hidden === true) - Number(a.hidden === true)),
    [tags, counts],
  );
  if (!shown.length) return null;
  return (
    <section>
      <SectionTitle>Tags</SectionTitle>
      <EdgeSquishScroll arrows className="-mx-3 -mt-3" contentClassName="gap-3 px-3 pt-3 pb-3">
        {shown.map((tag) => (
          <TagTile key={tag.id} tag={tag} count={counts.get(tag.id) ?? 0} />
        ))}
      </EdgeSquishScroll>
    </section>
  );
}

function TagTile({ tag, count }: { tag: LibraryTag; count: number }) {
  const { over, dropProps } = useTagDropZone(tag);
  return (
    <button
      type="button"
      onClick={() => openTag(tag.id)}
      {...dropProps}
      className={cn(
        "group/tile flex w-[13.5rem] shrink-0 items-center gap-3 rounded-[16px] p-3 text-left transition-[background-color,transform] duration-150 ease-out hover:bg-[color:var(--rf-well-raised)] active:scale-[0.98]",
        over ? "scale-[1.04] bg-[color:var(--rf-field-raised)]" : "bg-[color:var(--rf-well)]",
      )}
    >
      <span
        data-squish-cover
        className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[12px] bg-[color:var(--rf-well-raised)] transition-transform duration-150 ease-out group-hover/tile:scale-105"
      >
        <TagTint icon={tag.icon} color={tag.color} opacity={0.16} />
        <TagGlyph tag={tag} size={22} className="relative" bare />
      </span>
      <span className="min-w-0 flex-1">
        <HoverMarqueeText text={tag.name} slow className="block text-[14px] font-bold text-stone-100" />
        <span className="mt-0.5 flex items-center gap-1.5 text-[12px] text-stone-500">
          {tag.hidden ? <EyeOff size={12} className="shrink-0" aria-hidden /> : null}
          {count} video{count === 1 ? "" : "s"}
          {tag.hidden ? <span className="sr-only">, hidden from library</span> : null}
        </span>
      </span>
    </button>
  );
}
