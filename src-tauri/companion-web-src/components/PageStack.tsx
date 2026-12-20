import { AnimatePresence } from "motion/react";
import { DetailPage } from "./DetailPage";
import { DetailLayer } from "./PageLayer";
import { LibrarySectionPage } from "./library/LibrarySectionPage";
import { PcPage } from "./panels/PcPage";
import { SleepPage } from "./panels/SleepPage";
import { StoragePage } from "./panels/StoragePage";
import type { SleepTimer } from "./sidebar/sleepTimer";
import { isPanel, type Group, type PanelId, type StackPage } from "../library";
import type { CompanionItem, LibrarySort } from "../types";

type PanelData = {
  pcName: string;
  offline: boolean;
  onOffline: (on: boolean) => void;
  sleep: SleepTimer;
};

type Props = {
  panels: PanelData;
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
export function PageStack({ panels, stack, items, activeId, paused, libSort, playsHere, onLibSort, onBack, onOpen, onOpenArtist, onPlay, onShuffle, onTogglePlay }: Props) {
  const shared = { items, activeId, playsHere, onOpen, onPlay, onShuffle };
  return (
    <AnimatePresence initial={false}>
      {stack.map((page, depth) => (
        <DetailLayer key={`${depth}:${typeof page === "string" ? page : page.key}`} onBack={onBack}>
          {isPanel(page) ? (
            <PanelBody id={page} data={panels} onBack={onBack} />
          ) : typeof page === "string" ? (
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

type BodyProps = Pick<Props, "onBack"> & { id: PanelId; data: PanelData };

function PanelBody({ id, data, onBack }: BodyProps) {
  if (id === "pc") return <PcPage name={data.pcName} offline={data.offline} onOffline={data.onOffline} onBack={onBack} />;
  if (id === "storage") return <StoragePage onBack={onBack} />;
  return <SleepPage sleep={data.sleep} onBack={onBack} />;
}
