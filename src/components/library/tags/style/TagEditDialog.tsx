import { useState } from "react";
import { EyeOff } from "lucide-react";
import {
  SettingsModalBtnPrimary,
  SettingsModalBtnSecondary,
  SettingsModalShell,
  SettingsModalTextInput,
} from "@/components/settings/SettingsModalShell";
import { Switch } from "@/components/ui/Switch";
import { findPlainTagByName, type PlainTag } from "@/lib/libraryTags";
import { editTag, useLibraryTags } from "@/lib/libraryTagsStore";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { cn } from "@/lib/utils";
import { TagGlyph, TagTint } from "../TagChips";
import { TagColorSwatches, TagIconPicker } from "./TagStyleControls";

type Draft = Omit<PlainTag, "id">;

const HIDE_HINT = "Its videos leave the main library and only show on this tag's page, under Tags on the library home";

/** Name, color, icon and library visibility for one plain tag; nothing saves until Save. */
export function TagEditDialog({ tag, open, onClose }: { tag: PlainTag; open: boolean; onClose: () => void }) {
  const [draft, setDraft] = useState<Draft>(tag);
  const clash = useLibraryTags((s) => {
    const hit = findPlainTagByName(s, draft.name);
    return hit != null && hit.id !== tag.id;
  });

  // Reset on the open edge only, so live tag updates while open never wipe the draft.
  const [shownOpen, setShownOpen] = useState(open);
  if (open !== shownOpen) {
    setShownOpen(open);
    if (open) setDraft(tag);
  }

  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const blank = !draft.name.trim();
  const hidden = draft.hidden === true;
  const save = () => {
    editTag(tag.id, draft);
    if (draft.hidden && !tag.hidden) {
      useRuforgeStore.getState().notify(`${draft.name.trim()} videos now only show on its tag page`);
    }
    onClose();
  };

  return (
    <SettingsModalShell
      open={open}
      onClose={onClose}
      titleId="tag-edit-dialog"
      eyebrow={null}
      title="Edit tag"
      maxWidthClass="max-w-[30rem]"
      footer={
        <>
          <div className="mr-auto flex items-center gap-2.5" data-tooltip={HIDE_HINT}>
            <Switch size="sm" checked={hidden} onChange={(h) => set({ hidden: h })} label="Hide from library" />
            <button
              type="button"
              onClick={() => set({ hidden: !hidden })}
              className={cn(
                "flex items-center gap-1.5 text-[12.5px] font-semibold transition-colors",
                hidden ? "text-stone-100" : "text-stone-400 hover:text-stone-200",
              )}
            >
              <EyeOff size={13} strokeWidth={2.25} aria-hidden />
              Hide from library
            </button>
          </div>
          <SettingsModalBtnSecondary onClick={onClose}>Cancel</SettingsModalBtnSecondary>
          <SettingsModalBtnPrimary onClick={save} disabled={blank || clash}>
            Save
          </SettingsModalBtnPrimary>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <span className="relative flex h-[3.25rem] w-[3.25rem] shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[color:var(--rf-field)]">
            <TagTint icon={draft.icon} color={draft.color} opacity={0.18} />
            <TagGlyph tag={{ id: tag.id, kind: "plain", ...draft }} size={24} className="relative" bare />
          </span>
          <div className="min-w-0 flex-1">
            <SettingsModalTextInput value={draft.name} onChange={(name) => set({ name })} placeholder="Tag name" />
          </div>
        </div>
        {clash ? <p className="-mt-2 text-[12px] text-stone-400">another tag already has that name</p> : null}
        <TagColorSwatches value={draft.color} onChange={(color) => set({ color })} />
        <TagIconPicker name={draft.name} value={draft.icon} color={draft.color} onChange={(icon) => set({ icon })} />
      </div>
    </SettingsModalShell>
  );
}
