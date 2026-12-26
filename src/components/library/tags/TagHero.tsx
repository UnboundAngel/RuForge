import { useState } from "react";
import { Pencil, Trash2 } from "@/components/icons/blade/icons";
import type { LibraryTag } from "@/lib/libraryTags";
import { cn } from "@/lib/utils";
import { deleteTagWithConfirm } from "./deleteTag";
import { TagGlyph, TagTint } from "./TagChips";
import { TagEditDialog } from "./style/TagEditDialog";
import { TagRuleChips } from "./TagRulesPanel";
import { ACTION_PILL } from "./tagRuleClasses";

function metaLine(count: number, hidden: boolean | undefined): string {
  const videos = `${count} video${count === 1 ? "" : "s"}`;
  return hidden ? `${videos} · hidden from library` : videos;
}

/** Glyph, name and count, then one action row: Edit first, then the auto-tag rules as chips. */
export function TagHero({ tag, count }: { tag: LibraryTag; count: number }) {
  const [editing, setEditing] = useState(false);
  const plain = { id: tag.id, name: tag.name, icon: tag.icon, color: tag.color, hidden: tag.hidden };
  return (
    <header className="pb-8">
      <div className="flex items-end gap-6">
        <button
          type="button"
          onClick={() => setEditing(true)}
          aria-label={`Change ${tag.name}'s icon and color`}
          data-tooltip="Icon and color"
          className="relative flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-[28px] bg-[color:var(--rf-well-raised)] transition-[scale,filter] duration-150 ease-out hover:brightness-110 active:scale-[0.97]"
        >
          <TagTint icon={tag.icon} color={tag.color} opacity={0.2} />
          <TagGlyph tag={tag} size={48} className="relative" bare />
        </button>
        <div className="min-w-0 flex-1 pb-1">
          <h1 className="font-display truncate text-5xl font-black tracking-tight text-stone-50">{tag.name}</h1>
          <p className="mt-2 text-sm font-medium text-stone-400">{metaLine(count, tag.hidden)}</p>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setEditing(true)} className={ACTION_PILL}>
          <Pencil size={14} />
          Edit
        </button>
        <TagRuleChips tag={tag} />
        <button
          type="button"
          onClick={() => void deleteTagWithConfirm(tag)}
          aria-label={`Delete ${tag.name}`}
          data-tooltip="Delete tag"
          className={cn(ACTION_PILL, "px-0 w-9 justify-center hover:text-red-300")}
        >
          <Trash2 size={14} />
        </button>
      </div>
      <TagEditDialog tag={plain} open={editing} onClose={() => setEditing(false)} />
    </header>
  );
}
