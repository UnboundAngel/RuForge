import { useMemo, useState, type MouseEvent } from "react";
import { EyeOff, Tag, Trash2 } from "@/components/icons/blade/icons";
import { EdgeSquishScroll } from "@/components/ui/EdgeSquishScroll";
import { HoverMarqueeText } from "@/components/music/HoverMarqueeText";
import { MusicFloatingMenu, MusicMenuRow, MusicMenuSection } from "@/components/music/musicMenuUi";
import { MUSIC_MENU_ICON_SIZE, MUSIC_MENU_TONES } from "@/components/music/musicMenuTokens";
import { useLibraryTags } from "@/lib/libraryTagsStore";
import type { LibraryTag, LibraryTagsState } from "@/lib/libraryTags";
import { SectionTitle } from "../LibraryHome";
import { TagGlyph, TagTint } from "./TagChips";
import { deleteTagWithConfirm } from "./deleteTag";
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
 * they leave the main grid. Empty tags show too, or they could never be opened, filled by drag or deleted.
 */
export function LibraryTagShelf() {
  const tags = useAllTags();
  const videos = useLibraryTags((s) => s.videos);
  const counts = useMemo(() => countByTag(videos), [videos]);
  const shown = useMemo(
    () =>
      tags
        .filter((t) => t.kind === "plain")
        .sort((a, b) => Number(b.hidden === true) - Number(a.hidden === true)),
    [tags],
  );
  const [menu, setMenu] = useState<{ tag: LibraryTag; x: number; y: number } | null>(null);
  if (!shown.length) return null;
  return (
    <section>
      <SectionTitle>Tags</SectionTitle>
      <EdgeSquishScroll arrows className="-mx-3 -mt-3" contentClassName="gap-3 px-3 pt-3 pb-3">
        {shown.map((tag) => (
          <TagTile
            key={tag.id}
            tag={tag}
            count={counts.get(tag.id) ?? 0}
            onMenu={(e) => {
              e.preventDefault();
              setMenu({ tag, x: e.clientX, y: e.clientY });
            }}
          />
        ))}
      </EdgeSquishScroll>
      {menu ? <TagTileMenu {...menu} onClose={() => setMenu(null)} /> : null}
    </section>
  );
}

function TagTileMenu({ tag, x, y, onClose }: { tag: LibraryTag; x: number; y: number; onClose: () => void }) {
  const tone = MUSIC_MENU_TONES.navigate;
  const rows = [
    { label: "Open tag", Icon: Tag, run: () => openTag(tag.id) },
    { label: "Delete tag", Icon: Trash2, run: () => void deleteTagWithConfirm(tag), variant: "danger" as const },
  ];
  return (
    <MusicFloatingMenu
      open
      x={x}
      y={y}
      placement="cursor"
      theme="library"
      onClose={onClose}
      ariaLabel={`Actions for ${tag.name}`}
      measureKey={tag.id}
    >
      {rows.map(({ label, Icon, run, variant }) => (
        <MusicMenuSection key={label} label={label} tone={tone}>
          <MusicMenuRow
            tone={tone}
            label={label}
            variant={variant}
            icon={<Icon size={MUSIC_MENU_ICON_SIZE} />}
            onClick={() => {
              onClose();
              run();
            }}
          />
        </MusicMenuSection>
      ))}
    </MusicFloatingMenu>
  );
}

function TagTile({ tag, count, onMenu }: { tag: LibraryTag; count: number; onMenu: (e: MouseEvent) => void }) {
  const { over, dropProps } = useTagDropZone(tag);
  return (
    <button
      type="button"
      onClick={() => openTag(tag.id)}
      onContextMenu={onMenu}
      {...dropProps}
      className={cn(
        "flex w-[13.5rem] shrink-0 items-center gap-3 rounded-[16px] p-3 text-left transition-[background-color,transform] duration-150 ease-out hover:bg-[color:var(--rf-well-raised)] active:scale-[0.98]",
        over ? "scale-[1.04] bg-[color:var(--rf-field-raised)]" : "bg-[color:var(--rf-well)]",
      )}
    >
      <span
        data-squish-cover
        className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[12px] bg-[color:var(--rf-well-raised)]"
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
