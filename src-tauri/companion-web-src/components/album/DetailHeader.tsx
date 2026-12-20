import type { Ref } from "react";
import { Art } from "../Cards";
import { AlbumHero } from "./AlbumHero";
import { countLabel, totalLabel, type Group } from "../../library";

type Props = {
  group: Group;
  /** The artist's albums; counted in the artist header. */
  albums: Group[];
  titleRef: Ref<HTMLHeadingElement>;
  onOpenArtist: () => void;
};

/** Albums get the immersive hero, artists their full-bleed photo, collections a plain large title. */
export function DetailHeader({ group, albums, titleRef, onOpenArtist }: Props) {
  if (group.kind === "album") return <AlbumHero group={group} titleRef={titleRef} onOpenArtist={onOpenArtist} />;

  const stats = [
    countLabel(group.items),
    albums.length > 0 ? `${albums.length} ${albums.length === 1 ? "album" : "albums"}` : null,
    totalLabel(group.items),
  ].filter(Boolean).join(" · ");

  if (group.kind === "artist") {
    return (
      <header className="ph-hero">
        <Art item={group.cover} className="ph-hero-img" iconSize={64} size={1024} />
        <span className="ph-hero-scrim" aria-hidden />
        <div className="ph-hero-text">
          <h1 className="ph-hero-title" ref={titleRef}>{group.title}</h1>
          <p className="ph-hero-meta">{stats}</p>
        </div>
      </header>
    );
  }
  return (
    <header className="ph-collection-head">
      <h1 className="ph-hero-title" ref={titleRef}>{group.title}</h1>
      <p className="ph-hero-meta">{stats}</p>
    </header>
  );
}
