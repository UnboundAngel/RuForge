import { useRef, type Ref } from "react";
import { m } from "motion/react";
import { Art } from "../Cards";
import { useHeroParallax } from "./useHeroParallax";
import { totalLabel, countLabel, type Group } from "../../library";

type Props = {
  group: Group;
  titleRef: Ref<HTMLHeadingElement>;
  onOpenArtist: () => void;
};

/** The album's own art, blurred and darkened, is the page's backdrop; the sharp cover floats on it. */
export function AlbumHero({ group, titleRef, onOpenArtist }: Props) {
  const backRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  useHeroParallax(backRef, coverRef);
  const meta = ["Album", group.year ?? countLabel(group.items), totalLabel(group.items)].join(" · ");

  return (
    <header className="ph-ahero">
      <div className="ph-ahero-back" ref={backRef} aria-hidden>
        <Art item={group.cover} className="ph-ahero-blur" />
      </div>
      <div className="ph-ahero-cover" ref={coverRef}>
        <m.div
          className="ph-ahero-art"
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
        >
          <Art item={group.cover} className="ph-fill-art" iconSize={64} />
        </m.div>
      </div>
      <h1 className="ph-ahero-title" ref={titleRef}>{group.title}</h1>
      <button type="button" className="ph-ahero-artist" onClick={onOpenArtist}>
        {group.subtitle}
      </button>
      <p className="ph-ahero-meta">{meta}</p>
    </header>
  );
}
