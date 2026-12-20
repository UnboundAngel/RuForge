import { useState } from "react";
import { Ban, Check, Search } from "lucide-react";
import { TAG_COLORS, type TagColorId, type TagIconId } from "@/lib/tagStyle";
import { cn } from "@/lib/utils";
import { tagBrandArt } from "./tagBrandArt";
import { TAG_ICON_GROUPS, TAG_ICONS, searchTagIcons, suggestTagIcons, tagGlyphColor } from "./tagIcons";

const SWATCHES = [
  ...TAG_COLORS,
  { id: undefined, label: "No color", value: "var(--rf-field-raised)" },
] as const;

/**
 * One tap per color; the picked swatch carries a check instead of a ring so nothing glows.
 * The last swatch clears the color, which lets app icons show in their own colors again.
 */
export function TagColorSwatches({
  value,
  onChange,
  size = 24,
}: {
  value: TagColorId | undefined;
  onChange: (id: TagColorId | undefined) => void;
  size?: number;
}) {
  const mark = Math.round(size * 0.55);
  return (
    <div role="radiogroup" aria-label="Tag color" className="flex flex-wrap gap-2">
      {SWATCHES.map((c) => {
        const on = value === c.id;
        return (
          <button
            key={c.label}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={c.label}
            data-tooltip={c.label}
            onClick={() => onChange(c.id)}
            className={cn(
              "flex shrink-0 items-center justify-center rounded-full transition-transform duration-150 ease-out hover:scale-110 active:scale-95",
              on && "scale-110",
            )}
            style={{ width: size, height: size, background: c.value }}
          >
            {on ? (
              <Check size={mark} strokeWidth={3} className={c.id ? "text-stone-950/85" : "text-stone-100"} />
            ) : c.id ? null : (
              <Ban size={mark} strokeWidth={2.4} className="text-stone-400" />
            )}
          </button>
        );
      })}
    </div>
  );
}

type Pick = { value: TagIconId | undefined; color: TagColorId | undefined; onChange: (id: TagIconId) => void };

function IconShelf({ label, ids, pick }: { label?: string; ids: readonly TagIconId[]; pick: Pick }) {
  return (
    <section aria-label={label}>
      {label ? (
        <h3 className="px-1 pb-1.5 pt-3 text-[10.5px] font-bold uppercase tracking-[0.12em] text-stone-500">{label}</h3>
      ) : null}
      <div className="grid grid-cols-9 gap-1">
        {ids.map((id) => {
          const Art = tagBrandArt(id, pick.color);
          const Icon = TAG_ICONS[id][0];
          const on = (pick.value ?? "hash") === id;
          const tint = tagGlyphColor(id, pick.color);
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={id}
              data-tooltip={id}
              onClick={() => pick.onChange(id)}
              className={cn(
                "flex aspect-square items-center justify-center rounded-[10px] transition-[background-color,color,transform] duration-150 active:scale-95",
                on ? "bg-[color:var(--rf-field-raised)] text-stone-100" : "text-stone-400 hover:bg-[color:var(--rf-field-raised)] hover:text-stone-100",
              )}
              style={tint ? { color: tint } : undefined}
            >
              {Art ? <Art size={18} /> : <Icon size={18} strokeWidth={2.1} />}
            </button>
          );
        })}
      </div>
    </section>
  );
}

/**
 * Search sits inside the same well as the icons it filters, so the picker reads as one control.
 * With no query the icons come in shelves, led by the ones that match the tag's own name.
 */
export function TagIconPicker({
  name,
  value,
  color,
  onChange,
}: {
  name: string;
  value: TagIconId | undefined;
  color: TagColorId | undefined;
  onChange: (id: TagIconId) => void;
}) {
  const [query, setQuery] = useState("");
  const pick: Pick = { value, color, onChange };
  const found = query.trim() ? searchTagIcons(query) : null;
  const suggested = suggestTagIcons(name);
  return (
    <div className="overflow-hidden rounded-[16px] bg-[color:var(--rf-field)]">
      <label className="flex h-10 items-center gap-2 px-3.5 text-stone-500 focus-within:text-stone-300">
        <Search size={14} className="shrink-0" aria-hidden />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search icons, like twitch or horror"
          aria-label="Search icons"
          className="min-w-0 flex-1 border-0 bg-transparent text-[12.5px] text-stone-100 outline-none placeholder:text-stone-600"
        />
      </label>
      <div className="mx-3 h-px bg-white/[0.07]" aria-hidden />
      <div role="radiogroup" aria-label="Tag icon" className="rf-scrollbar h-[13.5rem] overflow-y-auto px-2 pb-2">
        {found ? (
          found.length ? (
            <IconShelf ids={found} pick={pick} />
          ) : (
            <p className="py-10 text-center text-[12px] text-stone-500">no icon for that, try another word</p>
          )
        ) : (
          <>
            {suggested.length ? <IconShelf label="Suggested" ids={suggested} pick={pick} /> : null}
            {TAG_ICON_GROUPS.map((g) => (
              <IconShelf key={g.label} label={g.label} ids={g.ids} pick={pick} />
            ))}
          </>
        )}
      </div>
    </div>
  );
}
