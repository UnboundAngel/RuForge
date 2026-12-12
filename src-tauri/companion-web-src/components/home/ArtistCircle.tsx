import { Art } from "../Cards";
import { MarqueeText } from "../MarqueeText";
import { SQUISH_COVER } from "../SquishShelf";
import type { Group } from "../../library";

/** Round artist photo in the strip under the top bar, sized like the story row in Instagram. */
export function ArtistCircle({ group, onOpen }: { group: Group; onOpen: () => void }) {
  return (
    <button type="button" className="ph-acircle" onClick={onOpen}>
      <span className="ph-acircle-art" {...SQUISH_COVER}>
        {group.cover?.hasThumb ? (
          <Art item={group.cover} className="ph-fill-art" />
        ) : (
          <span className="ph-acircle-initial">{group.title.charAt(0).toUpperCase()}</span>
        )}
      </span>
      <MarqueeText text={group.title} className="ph-acircle-name" hover />
    </button>
  );
}
