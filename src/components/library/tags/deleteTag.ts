import { askConfirm } from "@/components/confirmApi";
import type { LibraryTag } from "@/lib/libraryTags";
import { deleteTag, useLibraryTags } from "@/lib/libraryTagsStore";
import { useRuforgeStore } from "@/store/ruforgeStore";

function taggedCount(tagId: string): number {
  let count = 0;
  for (const refs of Object.values(useLibraryTags.getState().videos)) {
    if (refs.some((r) => r.tagId === tagId)) count++;
  }
  return count;
}

/** Confirm, then drop the tag, its rules and every video's link to it. The videos stay. */
export async function deleteTagWithConfirm(tag: LibraryTag): Promise<void> {
  if (tag.kind !== "plain") return;
  const count = taggedCount(tag.id);
  const name = `"${tag.name}"`;
  const videos = count
    ? `Its ${count} ${count === 1 ? "video stays" : "videos stay"} in your library`
    : "No videos have it yet";
  const rules = useLibraryTags.getState().rules.some((r) => r.tagId === tag.id) ? ", its auto-tag rules go with it" : "";
  const approved = await askConfirm({
    title: "Delete tag?",
    message: `Delete ${name}? ${videos}${rules}.`,
    emphasis: [name],
    confirmLabel: "Delete",
    cancelLabel: "Cancel",
    theme: "app",
  });
  if (!approved) return;
  deleteTag(tag.id);
  useRuforgeStore.getState().notify(`Deleted ${tag.name}`);
}
