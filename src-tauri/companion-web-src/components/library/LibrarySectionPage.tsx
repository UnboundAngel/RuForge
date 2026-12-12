import { useMemo, type Ref } from "react";
import { m } from "motion/react";
import { NavBar } from "../NavBar";
import { SaveAllButton } from "../SaveAllButton";
import { useLargeTitle } from "../useLargeTitle";
import { enterUp, pageTransition } from "../../motion";
import { useOfflineState } from "../../offlineStore";
import { isAudio, type Group } from "../../library";
import type { CompanionItem, LibrarySection, LibrarySort } from "../../types";
import { GroupGrid, ItemList } from "./LibraryBody";
import { SectionEmpty } from "./SectionEmpty";
import { SectionHead } from "./SectionHead";
import {
  SECTION_LABEL,
  isGroupSection,
  nextSort,
  sectionGroups,
  sectionItems,
  sortLabel,
  type GroupSection,
  type ItemSection,
} from "./libraryView";
import "./library.css";

type Shared = {
  items: CompanionItem[];
  sort: LibrarySort;
  activeId: string | null;
  playsHere: (item: CompanionItem) => boolean;
  onSort: (s: LibrarySort) => void;
  onOpen: (group: Group) => void;
  onPlay: (item: CompanionItem, list: CompanionItem[], context: string) => void;
  onShuffle: (list: CompanionItem[], context: string) => void;
};

type BodyProps<S> = Shared & { section: S; titleRef: Ref<HTMLHeadingElement> };

const CONTEXT: Record<ItemSection, string> = { songs: "Your songs", videos: "Your videos", saved: "On this phone" };

function GroupsBody({ section, titleRef, items, sort, playsHere, onSort, onOpen }: BodyProps<GroupSection>) {
  const groups = useMemo(() => sectionGroups(section, items, sort, playsHere), [section, items, sort, playsHere]);
  return (
    <>
      <SectionHead
        title={SECTION_LABEL[section]}
        titleRef={titleRef}
        count={groups.length}
        sortText={groups.length > 0 ? sortLabel(section, sort) : null}
        onSort={() => onSort(nextSort(section, sort))}
      />
      <m.div {...enterUp} transition={pageTransition}>
        {groups.length > 0 ? <GroupGrid groups={groups} order={sort} onOpen={onOpen} /> : <SectionEmpty section={section} />}
      </m.div>
    </>
  );
}

/** Nothing saved yet: the page turns into the one place to start, so Save gets the solid button here. */
function SavedEmpty({ songs }: { songs: CompanionItem[] }) {
  const action = songs.length > 0 ? <SaveAllButton items={songs} label="your songs" className="ph-lib-save-cta" /> : null;
  return <SectionEmpty section="saved" covers={songs} action={action} />;
}

function ItemsBody({ section, titleRef, items, sort, activeId, playsHere, onSort, onPlay, onShuffle }: BodyProps<ItemSection>) {
  const { saved } = useOfflineState();
  const list = useMemo(() => sectionItems(section, items, sort, saved), [section, items, sort, saved]);
  const playable = useMemo(() => list.filter(playsHere), [list, playsHere]);
  // On this phone saves from the whole song list: everything on it is already saved.
  const saveFrom = useMemo(
    () => (section === "saved" ? items.filter((i) => isAudio(i) && playsHere(i)) : playable),
    [section, items, playsHere, playable],
  );
  const context = CONTEXT[section];
  const saveLabel = section === "videos" ? "your videos" : "your songs";
  const empty = list.length === 0;

  return (
    <>
      <SectionHead
        title={SECTION_LABEL[section]}
        titleRef={titleRef}
        count={list.length}
        sortText={empty ? null : sortLabel(section, sort)}
        onSort={() => onSort(nextSort(section, sort))}
        play={playable.length > 0 ? { label: context, onPlay: () => onPlay(playable[0]!, playable, context), onShuffle: () => onShuffle(playable, context) } : null}
        tools={<SaveAllButton items={saveFrom} label={saveLabel} className="ph-lib-saveall" />}
      />
      <m.div {...enterUp} transition={pageTransition}>
        {empty && section === "saved" ? <SavedEmpty songs={saveFrom} /> : null}
        {empty && section !== "saved" ? <SectionEmpty section={section} /> : null}
        <ItemList section={section} items={list} order={sort} activeId={activeId} playsHere={playsHere} onPlayItem={(item) => onPlay(item, playable, context)} />
      </m.div>
    </>
  );
}

type Props = Shared & { section: LibrarySection; onBack: () => void };

/** A Library category pushed over the root. */
export function LibrarySectionPage({ section, onBack, ...shared }: Props) {
  const { titleRef, under } = useLargeTitle<HTMLHeadingElement>();
  return (
    <div className="ph-libpage">
      <NavBar title={SECTION_LABEL[section]} solid={under} onBack={onBack} />
      {isGroupSection(section) ? (
        <GroupsBody section={section} titleRef={titleRef} {...shared} />
      ) : (
        <ItemsBody section={section} titleRef={titleRef} {...shared} />
      )}
    </div>
  );
}
