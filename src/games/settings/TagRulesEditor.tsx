import { useMemo } from "react";
import { ChevronRight } from "@/components/icons/blade/icons";
import { HoverMarqueeText } from "../../components/music/HoverMarqueeText";
import { SettingsDescription } from "../../components/settings/settingsDescription";
import { TagGlyph } from "../../components/library/tags/TagChips";
import { useAllTags } from "../../components/library/tags/useVideoTags";
import { openTag } from "../../components/library/tags/openTag";
import { useLibraryTags } from "../../lib/libraryTagsStore";

/** Settings keeps only a way in: rules are edited on each tag's page, next to the videos they tag. */
export function TagRulesLinks() {
  const rules = useLibraryTags((s) => s.rules);
  const tags = useAllTags();
  const counts = useMemo(() => {
    const out = new Map<string, number>();
    for (const r of rules) if (r.tagId) out.set(r.tagId, (out.get(r.tagId) ?? 0) + 1);
    return out;
  }, [rules]);
  const withRules = tags.filter((t) => counts.has(t.id));

  return (
    <div className="space-y-3">
      <div className="rf-settings-row-label space-y-[0.1875rem]">
        <h4 className="text-stone-100">Tag rules</h4>
        <SettingsDescription
          className="max-w-md"
          description="Rules tag library videos by title, channel or description, on every finished download. Each tag keeps its rules on its own page. Open a tag here, or click any tag on a video."
        />
      </div>
      {withRules.length ? (
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {withRules.map((tag) => {
            const n = counts.get(tag.id) ?? 0;
            return (
              <button
                key={tag.id}
                type="button"
                onClick={() => openTag(tag.id)}
                className="group flex h-10 min-w-0 items-center gap-2.5 rounded-lg bg-white/[0.06] pl-3 pr-2 text-left transition-colors hover:bg-white/[0.1]"
              >
                <TagGlyph tag={tag} size={13} />
                <span className="min-w-0 flex-1 text-[13px] font-semibold text-stone-200 group-hover:text-[color:var(--accent)]">
                  <HoverMarqueeText text={tag.name} slow />
                </span>
                <span className="shrink-0 text-[11px] font-medium tabular-nums text-stone-500">
                  {n} rule{n === 1 ? "" : "s"}
                </span>
                <ChevronRight size={14} className="shrink-0 text-stone-600 group-hover:text-stone-300" />
              </button>
            );
          })}
        </div>
      ) : (
        <p className="text-[12px] text-stone-500">No rules yet. Open a tag to add one.</p>
      )}
    </div>
  );
}
