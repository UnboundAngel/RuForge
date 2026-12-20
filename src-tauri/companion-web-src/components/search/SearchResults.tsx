import { SaveAllButton } from "../SaveAllButton";
import type { CompanionItem } from "../../types";
import { AlbumGrid, AlbumList, ArtistList, Section, TrackList, VideoFeed, type ListProps } from "./ResultLists";
import type { Hits, Scope } from "./searchIndex";
import { TopResult } from "./TopResult";

const PREVIEW = { artists: 3, albums: 3, songs: 5, videos: 3 } as const;

type Props = Omit<ListProps, "onPlay"> & {
  onPlay: (item: CompanionItem, list: CompanionItem[]) => void;
  hits: Hits;
  scope: Scope;
  raw: string;
  /** A scope or the saved filter is narrowing the search, so widening is the next move. */
  narrowed: boolean;
  onScope: (s: Scope) => void;
  onWiden: () => void;
  onClear: () => void;
};

function tracksIn(hits: Hits, scope: Scope): CompanionItem[] {
  if (scope === "songs") return hits.songs;
  if (scope === "videos") return hits.videos;
  return scope === "all" ? [...hits.songs, ...hits.videos] : [];
}

function countIn(hits: Hits, scope: Scope, raw: string): number {
  if (scope === "artists") return hits.artists.length;
  if (scope === "albums") return hits.albums.length;
  // Browsing everything saved counts files, not the artists and albums they group into.
  const groups = scope === "all" && raw ? hits.artists.length + hits.albums.length : 0;
  return tracksIn(hits, scope).length + groups;
}

const NOUNS: Record<Scope, [string, string]> = {
  all: ["saved", "saved"],
  songs: ["song", "songs"],
  videos: ["video", "videos"],
  artists: ["artist", "artists"],
  albums: ["album", "albums"],
};

/** Typed queries count results; browsing a tab counts what is in it. */
function summaryOf(count: number, scope: Scope, raw: string): string {
  const [one, many] = raw ? ["result", "results"] : NOUNS[scope];
  return `${count} ${count === 1 ? one : many}`;
}

function NothingHere({ onBack }: { onBack: () => void }) {
  return (
    <div className="ph-find-none ph-pad-x">
      <p className="ph-find-none-title">dang.. nothing in here yet</p>
      <p className="ph-find-none-sub">it fills up as you download and save</p>
      <button type="button" className="ph-find-none-btn" onClick={onBack}>
        Back to search
      </button>
    </div>
  );
}

function Nothing({ raw, narrowed, onWiden, onClear }: Pick<Props, "raw" | "narrowed" | "onWiden" | "onClear">) {
  return (
    <div className="ph-find-none ph-pad-x">
      <p className="ph-find-none-title">dang.. nothing matches "{raw}"</p>
      <p className="ph-find-none-sub">{narrowed ? "it might be outside this filter, so try everything" : "check the spelling, or try fewer letters"}</p>
      <button type="button" className="ph-find-none-btn" onClick={narrowed ? onWiden : onClear}>
        {narrowed ? "Search everything" : "Clear search"}
      </button>
    </div>
  );
}

function Everything(p: ListProps & Pick<Props, "hits" | "onScope">) {
  const { hits, onScope } = p;
  const { top } = hits;
  // The top result already has its own card, so it is not repeated in the list below it.
  const artists = hits.artists.filter((g) => g !== top?.group);
  const albums = hits.albums.filter((g) => g !== top?.group);
  const songs = hits.songs.filter((i) => i !== top?.item);
  const videos = hits.videos.filter((i) => i !== top?.item);
  const more = (scope: Scope, len: number, cap: number) => (len > cap ? () => onScope(scope) : undefined);
  return (
    <>
      {top ? (
        <Section order={1} title="Top result">
          <div className="ph-pad-x">
            <TopResult top={top} activeId={p.activeId} onPlay={p.onPlay} onOpen={p.onOpen} />
          </div>
        </Section>
      ) : null}
      {artists.length > 0 ? (
        <Section order={2} title="Artists" onMore={more("artists", artists.length, PREVIEW.artists)}>
          <ArtistList groups={artists.slice(0, PREVIEW.artists)} q={p.q} onOpen={p.onOpen} />
        </Section>
      ) : null}
      {albums.length > 0 ? (
        <Section order={3} title="Albums" onMore={more("albums", albums.length, PREVIEW.albums)}>
          <AlbumList groups={albums.slice(0, PREVIEW.albums)} q={p.q} onOpen={p.onOpen} />
        </Section>
      ) : null}
      {songs.length > 0 ? (
        <Section order={4} title="Songs" onMore={more("songs", songs.length, PREVIEW.songs)}>
          <TrackList {...p} items={songs.slice(0, PREVIEW.songs)} />
        </Section>
      ) : null}
      {videos.length > 0 ? (
        <Section order={5} title="Videos" onMore={more("videos", videos.length, PREVIEW.videos)}>
          <TrackList {...p} items={videos.slice(0, PREVIEW.videos)} />
        </Section>
      ) : null}
    </>
  );
}

function Scoped({ scope, hits, ...p }: ListProps & Pick<Props, "hits" | "scope">) {
  if (scope === "songs") return <TrackList {...p} items={hits.songs} />;
  if (scope === "videos") return <VideoFeed {...p} items={hits.videos} />;
  if (scope === "artists") return <ArtistList groups={hits.artists} q={p.q} onOpen={p.onOpen} />;
  return <AlbumGrid groups={hits.albums} onOpen={p.onOpen} />;
}

export function SearchResults({ hits, scope, raw, narrowed, onScope, onWiden, onClear, onPlay, ...rest }: Props) {
  const count = countIn(hits, scope, raw);
  if (count === 0 && !raw) return <NothingHere onBack={onWiden} />;
  if (count === 0) return <Nothing raw={raw} narrowed={narrowed} onWiden={onWiden} onClear={onClear} />;
  const playable = tracksIn(hits, scope).filter(rest.playsHere);
  // Whatever is tapped queues behind the rest of what this scope found.
  const p: ListProps = { ...rest, onPlay: (item) => onPlay(item, playable) };
  return (
    <>
      <div className="ph-find-sum ph-pad-x">
        <span>{summaryOf(count, scope, raw)}</span>
        {playable.length > 0 ? <SaveAllButton items={playable} label={raw ? `results for "${raw}"` : `all ${NOUNS[scope][1]}`} className="ph-saved-pill" /> : null}
      </div>
      {scope === "all" ? <Everything {...p} hits={hits} onScope={onScope} /> : <Scoped {...p} hits={hits} scope={scope} />}
    </>
  );
}
