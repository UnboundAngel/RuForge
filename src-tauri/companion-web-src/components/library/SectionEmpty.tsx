import type { ComponentType, ReactNode } from "react";
import { Art } from "../Cards";
import type { CompanionItem, LibrarySection } from "../../types";
import { CATEGORIES, type IconProps } from "./CategoryList";
import { SavedMark } from "./LibraryEntry";
import "./void.css";

const COPY: Record<LibrarySection, { title: string; line: string }> = {
  songs: { title: "no songs yet", line: "grab some in RuForge on your PC and they land here" },
  albums: { title: "no albums yet", line: "albums show up once two or more songs share an album tag" },
  artists: { title: "no artists yet", line: "artists show up once your songs have artist tags" },
  videos: { title: "no videos yet", line: "grab some in RuForge on your PC and they land here" },
  saved: { title: "nothing on this phone yet", line: "save your songs and they play without the PC" },
};

const ICON = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.Icon])) as Record<LibrarySection, ComponentType<IconProps>>;

/** Three of the user's own covers fanned out, the front one wearing the same saved mark a row shows. */
function CoverFan({ covers }: { covers: CompanionItem[] }) {
  return (
    <span className="ph-void-fan" aria-hidden>
      {covers.map((item, i) => (
        <span key={item.id} className={`ph-void-cover ph-void-cover--${i}`}>
          <Art item={item} className="ph-fill-art" iconSize={28} />
        </span>
      ))}
      <SavedMark size={36} className="ph-void-mark" />
    </span>
  );
}

type Props = {
  section: LibrarySection;
  /** Covers for the art motif; with fewer than three the section's own icon stands in. */
  covers?: CompanionItem[];
  action?: ReactNode;
};

/** An empty category: one composed block centered in the page, motif, title, a line, then the way out. */
export function SectionEmpty({ section, covers = [], action }: Props) {
  const Icon = ICON[section];
  const fan = covers.length >= 3 ? covers.slice(0, 3) : null;
  return (
    <div className="ph-void">
      {fan ? (
        <CoverFan covers={fan} />
      ) : (
        <span className="ph-void-icon" aria-hidden>
          <Icon size={44} strokeWidth={1.6} />
        </span>
      )}
      <h2 className="ph-void-title">{COPY[section].title}</h2>
      <p className="ph-void-line">{COPY[section].line}</p>
      {action ? <div className="ph-void-action">{action}</div> : null}
    </div>
  );
}
