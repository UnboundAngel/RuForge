import { CoverCard } from "../Cards";
import { Shelf } from "../SquishShelf";
import { markPageOrigin } from "../pageOrigin";
import { addedAgo, countLabel, totalLabel, type Group } from "../../library";

type Props = {
  group: Group;
  /** The artist's other albums in the library, this one left out. */
  more: Group[];
  onOpen: (group: Group) => void;
};

function addedLine(group: Group): string | null {
  const newest = Math.max(0, ...group.items.map((i) => i.addedAt ?? 0));
  const ago = addedAgo(newest || undefined);
  return ago ? ago.charAt(0).toUpperCase() + ago.slice(1) : null;
}

/** Apple Music style release notes, then the artist's other albums so a short album does not end in a void. */
export function AlbumFooter({ group, more, onOpen }: Props) {
  const lines = [group.year ? String(group.year) : null, `${countLabel(group.items)}, ${totalLabel(group.items)}`, addedLine(group)];
  return (
    <footer className="ph-afoot">
      <p className="ph-afoot-info">
        {lines.filter(Boolean).map((line) => <span key={line}>{line}</span>)}
      </p>
      {more.length > 0 ? (
        <Shelf title={`More by ${group.subtitle}`} className="ph-afoot-more">
          {more.map((a) => (
            <CoverCard
              key={a.key}
              cover={a.cover}
              title={a.title}
              subtitle={a.year ? String(a.year) : countLabel(a.items)}
              onClick={(card) => {
                markPageOrigin(card.querySelector(".ph-cover-card-art"));
                onOpen(a);
              }}
            />
          ))}
        </Shelf>
      ) : null}
    </footer>
  );
}
