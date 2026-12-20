import { useState } from "react";
import type { TagLook } from "@/lib/libraryTags";
import type { TagColorId } from "@/lib/tagStyle";
import { TagColorSwatches } from "./TagStyleControls";
import { guessTagIcon, tagGlyphColor, tagIconComponent } from "./tagIcons";

/**
 * Inline naming row for a new tag. The icon follows the name as it is typed ("pizza" gets a
 * pizza), the color is one tap below; both stay editable later on the tag's page.
 */
export function NewTagForm({
  onCreate,
  onCancel,
}: {
  onCreate: (name: string, look: TagLook) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<TagColorId | undefined>(undefined);
  const icon = guessTagIcon(name);
  const Icon = tagIconComponent(icon);
  const tint = tagGlyphColor(icon, color);
  return (
    <form
      className="flex flex-col gap-2 rounded-lg bg-white/[0.06] p-1.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onCreate(name, { icon, color });
      }}
    >
      <div className="flex h-5 items-center gap-2">
        <Icon
          size={14}
          strokeWidth={2.25}
          className="shrink-0 text-white/50 transition-colors duration-150"
          style={tint ? { color: tint } : undefined}
          aria-hidden
        />
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && !name) onCancel();
          }}
          placeholder="Tag name"
          aria-label="New tag name"
          className="min-w-0 flex-1 border-0 bg-transparent text-[12px] text-white outline-none placeholder:text-white/35"
        />
      </div>
      <TagColorSwatches value={color} onChange={setColor} size={16} />
    </form>
  );
}
