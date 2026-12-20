import { Art } from "../Cards";
import { BlurBackdrop } from "../BlurBackdrop";
import type { CompanionItem } from "../../types";
import type { SearchIndex, Scope } from "./searchIndex";

export type BrowsePick = Exclude<Scope, "all"> | "saved";

type Tile = { id: BrowsePick; label: string; count: number; art: CompanionItem | null };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function tilesOf(ix: SearchIndex, saved: CompanionItem[]): Tile[] {
  const tiles: Tile[] = [
    { id: "songs", label: "Songs", count: ix.songs.length, art: ix.songs[0]?.v ?? null },
    { id: "videos", label: "Videos", count: ix.videos.length, art: ix.videos[0]?.v ?? null },
    { id: "artists", label: "Artists", count: ix.artists.length, art: ix.artists[0]?.v.cover ?? null },
    { id: "albums", label: "Albums", count: ix.albums.length, art: ix.albums[0]?.v.cover ?? null },
    { id: "saved", label: "On this phone", count: saved.length, art: saved[0] ?? null },
  ];
  return tiles.filter((t) => t.count > 0);
}

const COUNT_WORDS: Record<BrowsePick, [string, string]> = {
  songs: ["song", "songs"],
  videos: ["video", "videos"],
  artists: ["artist", "artists"],
  albums: ["album", "albums"],
  saved: ["saved", "saved"],
};

/** The resting page's main body: each part of the library as its own art, so the first screen is never a blank field. */
export function BrowseGrid({ index, saved, onPick }: { index: SearchIndex; saved: CompanionItem[]; onPick: (pick: BrowsePick) => void }) {
  const tiles = tilesOf(index, saved);
  if (tiles.length === 0) return null;
  return (
    <section className="ph-find-sec ph-pad-x">
      <h2 className="ph-find-title ph-browse-head">Browse</h2>
      <div className="ph-browse-grid">
        {tiles.map((t) => (
          <button key={t.id} type="button" className={`ph-btile ph-btile--${t.id}`} onClick={() => onPick(t.id)}>
            <BlurBackdrop item={t.art} className="ph-btile-bg" saturate={1.5} brightness={0.62} />
            <Art item={t.art} className="ph-btile-art" iconSize={28} />
            <span className="ph-btile-text">
              <span className="ph-btile-label">{t.label}</span>
              <span className="ph-btile-count">{plural(t.count, ...COUNT_WORDS[t.id])}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
