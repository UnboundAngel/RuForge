import { AnimatePresence } from "motion/react";
import { DetailPage } from "./DetailPage";
import { DetailLayer } from "./PageLayer";
import { LibrarySectionPage } from "./library/LibrarySectionPage";
import type { Group, StackPage } from "../library";
import type { CompanionItem, LibrarySort } from "../types";

type Props = {
  stack: StackPage[];
  items: CompanionItem[];
  activeId: string | null;
  paused: boolean;
  libSort: LibrarySort;
  playsHere: (item: CompanionItem) => boolean;
  onLibSort: (s: LibrarySort) => void;
  onBack: () => void;
  onOpen: (group: Group) => void;
  onOpenArtist: (item: CompanionItem) => void;
  onPlay: (item: CompanionItem, list: CompanionItem[], context: string) => void;
  onShuffle: (list: CompanionItem[], context: string) => void;
  onTogglePlay: () => void;
};

/** Every pushed page, each sliding in over the last with its own scroll and a swipe back. */
export function PageStack({ stack, items, activeId, paused, libSort, playsHere, onLibSort, onBack, onOpen, onOpenArtist, onPlay, onShuffle, onTogglePlay }: Props) {
  const shared = { items, activeId, playsHere, onOpen, onPlay, onShuffle };
  return (
    <AnimatePresence initial={false}>
      {stack.map((page, depth) => (
        <DetailLayer key={`${depth}:${typeof page === "string" ? page : page.key}`} onBack={onBack}>
          {typeof page === "string" ? (
            <LibrarySectionPage section={page} sort={libSort} onSort={onLibSort} onBack={onBack} {...shared} />
          ) : (
            <DetailPage
              group={page}
              allItems={items}
              activeId={activeId}
              paused={paused}
              playsHere={playsHere}
              onBack={onBack}
              onOpen={onOpen}
              onOpenArtist={onOpenArtist}
              onPlay={onPlay}
              onShuffle={onShuffle}
              onTogglePlay={onTogglePlay}
            />
          )}
        </DetailLayer>
      ))}
    </AnimatePresence>
  );
}
