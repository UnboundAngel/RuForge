import type { ComponentType } from "react";
import { ChevronRight, CircleArrowDown, Disc3, MicVocal, Music, Tv } from "../icons";
import type { LibrarySection } from "../../types";
import { SECTION_LABEL } from "./libraryView";

export type IconProps = { size?: number; strokeWidth?: number; className?: string };

export const CATEGORIES: Array<{ id: LibrarySection; Icon: ComponentType<IconProps> }> = [
  { id: "songs", Icon: Music },
  { id: "albums", Icon: Disc3 },
  { id: "artists", Icon: MicVocal },
  { id: "videos", Icon: Tv },
  { id: "saved", Icon: CircleArrowDown },
];

type Props = { counts: Record<LibrarySection, number>; onOpen: (section: LibrarySection) => void };

/** The data attributes are what the scroll collapse moves: each glyph flies up into the bar, the rest fades. */
export function CategoryList({ counts, onOpen }: Props) {
  return (
    <nav className="ph-lib-cats" aria-label="Library">
      {CATEGORIES.map(({ id, Icon }) => (
        <button key={id} type="button" className="ph-lib-cat" data-cat-row data-swipe-open onClick={() => onOpen(id)}>
          <span className="ph-lib-cat-glyph" data-cat-glyph>
            <Icon size={28} strokeWidth={1.75} />
          </span>
          <span className="ph-lib-cat-rest" data-cat-rest>
            <span className="ph-lib-cat-label">{SECTION_LABEL[id]}</span>
            <span className="ph-lib-cat-count">{counts[id]}</span>
            <ChevronRight size={20} strokeWidth={2.25} className="ph-lib-cat-chev" />
          </span>
        </button>
      ))}
    </nav>
  );
}
