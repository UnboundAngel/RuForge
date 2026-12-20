import { memo, useCallback, useDeferredValue, useMemo, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { CONTENT_ENTER, FADE_OUT, enterUp } from "../../motion";
import { useOfflineState } from "../../offlineStore";
import { byRecent, type Group } from "../../library";
import { BrowseGrid, type BrowsePick } from "./BrowseGrid";
import type { CompanionItem } from "../../types";
import { FilterChips } from "./FilterChips";
import { SearchField } from "./SearchField";
import { PageHeader } from "../PageHeader";
import { clearSearches, dropSearch, pushSearch, readSearches } from "./searchHistory";
import { buildIndex, playedItems, search, type Scope } from "./searchIndex";
import { SearchRest } from "./SearchRest";
import { SearchResults } from "./SearchResults";
import "./search.css";

const PLACEHOLDER: Record<Scope, string> = {
  all: "What do you want to play?",
  songs: "Search songs",
  videos: "Search videos",
  artists: "Search artists",
  albums: "Search albums",
};

type Props = {
  items: CompanionItem[];
  query: string;
  recentIds: string[];
  activeId: string | null;
  playsHere: (item: CompanionItem) => boolean;
  onQuery: (q: string) => void;
  onPlay: (item: CompanionItem, list: CompanionItem[], context: string) => void;
  onOpen: (group: Group) => void;
};

export const SearchView = memo(function SearchView({ items: allItems, query, recentIds, activeId, playsHere, onQuery, onPlay, onOpen }: Props) {
  const saved = useOfflineState().saved;
  const [scope, setScope] = useState<Scope>("all");
  const [savedOnly, setSavedOnly] = useState(false);
  const [recent, setRecent] = useState(readSearches);

  const items = useMemo(() => (savedOnly ? allItems.filter((i) => saved.has(i.id)) : allItems), [allItems, saved, savedOnly]);
  const index = useMemo(() => buildIndex(items, playsHere), [items, playsHere]);
  const played = useMemo(() => playedItems(items, recentIds, playsHere), [items, recentIds, playsHere]);

  const artists = useMemo(() => index.artists.slice(0, 12).map((a) => a.v), [index]);
  const savedItems = useMemo(() => byRecent(allItems.filter((i) => saved.has(i.id))), [allItems, saved]);

  // Results trail the keystroke by a frame so typing stays instant on a big library.
  const q = useDeferredValue(query.trim().toLowerCase());
  // A tab or the saved filter with nothing typed browses all of it instead of a blank page.
  const browsing = scope !== "all" || savedOnly;
  const hits = useMemo(() => (q || browsing ? search(index, q) : null), [index, q, browsing]);

  const remember = useCallback(() => {
    if (query.trim()) setRecent(pushSearch(query));
  }, [query]);
  const play = useCallback(
    (item: CompanionItem, list: CompanionItem[]) => {
      remember();
      onPlay(item, list, "Search");
    },
    [remember, onPlay],
  );
  const open = useCallback(
    (group: Group) => {
      remember();
      onOpen(group);
    },
    [remember, onOpen],
  );
  const widen = useCallback(() => {
    setScope("all");
    setSavedOnly(false);
  }, []);
  const pick = useCallback((p: BrowsePick) => {
    if (p === "saved") setSavedOnly(true);
    else setScope(p);
  }, []);

  return (
    <div className="ph-searchtab">
      <PageHeader title="Search">
        <SearchField
          value={query}
          placeholder={savedOnly ? "Search saved on this phone" : PLACEHOLDER[scope]}
          onChange={onQuery}
          onSubmit={remember}
        />
        <AnimatePresence initial={false}>
          {query.trim() || browsing ? (
            <m.div key="chips" {...enterUp} exit={{ opacity: 0, y: -6, transition: FADE_OUT }} transition={CONTENT_ENTER}>
              <FilterChips scope={scope} savedOnly={savedOnly} onScope={setScope} onSaved={setSavedOnly} />
            </m.div>
          ) : null}
        </AnimatePresence>
      </PageHeader>
      {/* The old body fades out before the new one rises, so swapping results and browse never cuts. */}
      <AnimatePresence mode="wait" initial={false}>
        <m.div key={hits ? "hits" : "rest"} {...enterUp} exit={{ opacity: 0, transition: FADE_OUT }} transition={CONTENT_ENTER}>
          {hits ? (
            <SearchResults
              hits={hits}
              scope={scope}
              q={q}
              raw={query.trim()}
              narrowed={scope !== "all" || savedOnly}
              activeId={activeId}
              playsHere={playsHere}
              onPlay={play}
              onOpen={open}
              onScope={setScope}
              onWiden={widen}
              onClear={() => onQuery("")}
            />
          ) : (
            <SearchRest
              recent={recent}
              played={played}
              artists={artists}
              browse={allItems.length > 0 ? <BrowseGrid index={index} saved={savedItems} onPick={pick} /> : null}
              activeId={activeId}
              onPick={onQuery}
              onDrop={(term) => setRecent(dropSearch(term))}
              onClear={() => setRecent(clearSearches())}
              onPlay={onPlay}
              onOpen={open}
            />
          )}
        </m.div>
      </AnimatePresence>
    </div>
  );
});
