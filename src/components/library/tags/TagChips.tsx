import { Gamepad2 } from "lucide-react";
import { FadePresence } from "@/components/motion/PageSwap";
import { tagGlyphColor, tagIconComponent } from "./style/tagIcons";
import { FallbackImg } from "@/components/ui/FallbackImg";
import { HoverMarqueeText } from "@/components/music/HoverMarqueeText";
import type { LibraryTag } from "@/lib/libraryTags";
import type { TagColorId, TagIconId } from "@/lib/tagStyle";
import { brandDarkTile } from "./style/tagBrands";
import { tagBrandArt } from "./style/tagBrandArt";
import { cn } from "@/lib/utils";
import { openTag } from "./openTag";
import { useGameIcon } from "@/lib/gameIconsStore";

type GlyphProps = { tag: LibraryTag; size?: number; className?: string; bare?: boolean };

/** `bare` is for glyphs drawn on a tile that already wears the app's own tile color (TagTint). */
export function TagGlyph({ tag, size = 12, className, bare }: GlyphProps) {
  const icon = useGameIcon(tag.gameId);
  if (tag.kind !== "game") {
    const Art = tagBrandArt(tag.icon, tag.color);
    if (Art) return <Art size={size} bare={bare} className={cn("shrink-0", className)} />;
    const Icon = tagIconComponent(tag.icon);
    const color = tagGlyphColor(tag.icon, tag.color);
    return (
      <Icon
        size={size}
        strokeWidth={tag.icon ? 2.25 : 2.5}
        className={cn("shrink-0", !color && "text-stone-500", className)}
        style={color ? { color } : undefined}
      />
    );
  }
  const fallback = <Gamepad2 size={size} strokeWidth={2.25} className={cn("shrink-0 text-stone-400", className)} />;
  return (
    <FallbackImg
      src={icon}
      fallback={fallback}
      className={cn("shrink-0 rounded-[4px] object-contain", className)}
      style={{ width: size + 2, height: size + 2 }}
    />
  );
}

/** The wash behind a tag's tile: its color faintly, or a dark-tile app's own solid tile when no color is picked. */
export function TagTint({ icon, color, opacity }: { icon?: TagIconId; color?: TagColorId; opacity: number }) {
  const tile = color ? undefined : brandDarkTile(icon);
  const tint = tile ?? tagGlyphColor(icon, color);
  if (!tint) return null;
  return <span className="absolute inset-0" style={{ background: tint, opacity: tile ? 1 : opacity }} aria-hidden />;
}

/**
 * A tag as a link in the byline's own voice: the game reads as its icon and name, plain tags as
 * `#name`. No pill, so a tagged card reads as metadata rather than a row of buttons.
 */
export function TagLink({ tag, className }: { tag: LibraryTag; className?: string }) {
  const game = tag.kind === "game";
  return (
    <button
      type="button"
      data-tooltip={game ? `Videos for ${tag.name}` : `Videos tagged ${tag.name}`}
      onClick={(e) => {
        e.stopPropagation();
        openTag(tag.id);
      }}
      className={cn(
        "group/tag inline-flex min-w-0 max-w-[11rem] items-center gap-1.5 text-[12px] font-semibold transition-colors duration-150 hover:text-[color:var(--accent)]",
        game ? "text-stone-300" : "text-stone-500",
        className,
      )}
    >
      {game || tag.icon || tag.color ? (
        <TagGlyph tag={tag} size={13} />
      ) : (
        <span aria-hidden className="-mr-1 text-stone-600 transition-colors duration-150 group-hover/tag:text-[color:var(--accent)]">
          #
        </span>
      )}
      <HoverMarqueeText text={tag.name} slow className="min-w-0" />
    </button>
  );
}

/**
 * Tag marker on the thumbnail, the way a store marks a platform: the game's icon sits in the
 * corner and opens out to its name while the card is hovered. A video with only plain tags gets
 * a `#` marker instead. The full list opens from the marker when there is more than one tag.
 * `hidden` is for moments something else owns that corner (scrub preview build): it fades out.
 */
export function TagBadge({ tags, expanded, hidden = false }: BadgeProps & { hidden?: boolean }) {
  return (
    <FadePresence show={tags.length > 0 && !hidden} className="absolute left-2.5 top-2.5 z-30">
      <TagBadgeChip tags={tags} expanded={expanded} />
    </FadePresence>
  );
}

type BadgeProps = { tags: readonly LibraryTag[]; expanded: boolean };

function TagBadgeChip({ tags, expanded }: BadgeProps) {
  const [primary, ...rest] = tags;
  if (!primary) return null;
  const label = rest.length ? `${primary.name} +${rest.length}` : primary.name;
  return (
    <div className="group/badge relative" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        data-tooltip={primary.kind === "game" ? `Videos for ${primary.name}` : `Videos tagged ${primary.name}`}
        onClick={() => openTag(primary.id)}
        className="flex h-7 max-w-full items-center rounded-[9px] bg-black/60 pl-[5px] pr-[5px] text-[11px] font-bold text-white/90 backdrop-blur-md transition-colors duration-150 hover:bg-black/80"
      >
        <TagGlyph tag={primary} size={16} className="text-white/80" />
        <span
          className={cn(
            "overflow-hidden whitespace-nowrap transition-[max-width,opacity,margin] duration-200 ease-out",
            expanded ? "ml-1.5 mr-1 max-w-[12rem] opacity-100" : "ml-0 mr-0 max-w-0 opacity-0",
          )}
        >
          {label}
        </span>
      </button>
      {rest.length ? (
        <div className="invisible absolute left-0 top-full z-40 pt-1.5 opacity-0 transition-opacity duration-150 group-hover/badge:visible group-hover/badge:opacity-100">
          <div className="flex w-max max-w-[16rem] flex-col items-start gap-2 rounded-[14px] bg-[color:var(--rf-popover-bg)] px-3 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
            {tags.map((tag) => (
              <TagLink key={tag.id} tag={tag} />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
