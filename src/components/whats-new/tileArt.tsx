import { GripVertical, ShieldCheck } from "lucide-react";
import releaseLogo from "@/assets/brand/ruforge-logo.svg";
import { GamesTileArt } from "@games";
import type { LibraryTag } from "@/lib/libraryTags";
import { FallbackImg } from "../ui/FallbackImg";
import { TagGlyph } from "../library/tags/TagChips";
import { MusicMissingCover } from "../music/MusicMissingCover";
import { useArtSongs, useArtVideo, useArtWall, WALL_SIZE, type ArtSong } from "./tileArtMedia";
import { MOCK_GAMES, MOCK_SONGS, MOCK_VIDEO, MOCK_WALL } from "./tileArtMock";
import "./tileArt.css";

// Only for a library with no tags yet: the apps people tag first.
const SAMPLE_TAGS: LibraryTag[] = [
  { id: "wn-yt", name: "YouTube", kind: "plain", icon: "youtube" },
  { id: "wn-twitch", name: "Twitch", kind: "plain", icon: "twitch" },
];

function TagChip({ tag }: { tag: LibraryTag }) {
  return (
    <span className="flex h-7 w-fit items-center gap-1.5 rounded-[9px] bg-black/60 pl-[5px] pr-2 text-[11px] font-bold text-white/90 backdrop-blur-md">
      <TagGlyph tag={tag} size={16} className="text-white/80" />
      <span className="max-w-[9rem] truncate">{tag.name}</span>
    </span>
  );
}

/** The user's own video with its tags in the corner, exactly where the library puts them. */
export function LibraryArt() {
  const video = useArtVideo();
  const tags = video.tags.length ? video.tags : SAMPLE_TAGS;
  return (
    <span className="absolute inset-0 overflow-hidden">
      <FallbackImg
        src={video.thumbs}
        local
        className="size-full object-cover"
        fallback={<img src={MOCK_VIDEO} alt="" draggable={false} className="size-full object-cover" />}
      />
      <span className="absolute left-2.5 top-2.5 flex flex-col gap-1">
        {tags.map((tag) => (
          <TagChip key={tag.id} tag={tag} />
        ))}
      </span>
    </span>
  );
}

const QUEUE_COVERS = 4;
const LIFTED_COVER = 1;

function QueueCover({ song, local, lifted }: { song: ArtSong; local: boolean; lifted: boolean }) {
  return (
    <span
      className={`relative size-[72px] shrink-0 overflow-hidden rounded-[10px] ${lifted ? "-translate-y-1.5 scale-110 shadow-[0_8px_16px_rgb(0_0_0/0.55)]" : ""}`}
    >
      <FallbackImg
        src={song.covers}
        local={local}
        thumb
        className="size-full object-cover"
        fallback={<MusicMissingCover className="size-full" />}
      />
      {lifted ? (
        <span className="absolute right-1 top-1 grid size-5 place-items-center rounded-[6px] bg-black/65 text-white">
          <GripVertical size={12} aria-hidden />
        </span>
      ) : null}
    </span>
  );
}

/** Music's Queue mid-drag: the user's own newest covers in a row, one lifted out of line, in Music's red on black. */
export function MusicArt() {
  const songs = useArtSongs();
  // Bundled songs fill the row past the user's own so it never shows a short one.
  const covers = [...songs, ...MOCK_SONGS].slice(0, QUEUE_COVERS);
  // A lone real song is the one held, not a stand-in beside it.
  const lifted = songs.length === 1 ? 0 : LIFTED_COVER;
  return (
    <span className="rf-wn-art-music absolute inset-0 flex items-center justify-center gap-2">
      {covers.map((song, i) => (
        <QueueCover key={song.key} song={song} local={i < songs.length} lifted={i === lifted} />
      ))}
    </span>
  );
}

/** A shelf of portrait capsules like a Steam library, running off the right edge. */
function MockGames() {
  return (
    <span className="absolute inset-0 flex items-center gap-2 overflow-hidden pl-3">
      {MOCK_GAMES.map((src) => (
        <img key={src} src={src} alt="" draggable={false} className="h-[84px] w-14 shrink-0 rounded-[8px] object-cover" />
      ))}
    </span>
  );
}

/** One of the user's games as the wallpaper; with no game art yet, a shelf of bundled capsules. */
export function GamesArt() {
  return <GamesTileArt fallback={<MockGames />} />;
}

/** The badge's ring matches its cutout to the tile behind the icon. */
function VerifiedIcon() {
  return (
    <span className="relative">
      <img src={releaseLogo} alt="" draggable={false} className="size-14" />
      <span className="absolute -bottom-1.5 -right-1.5 grid size-6 place-items-center rounded-full bg-[color:var(--accent)] text-[color:var(--rf-on-accent)] ring-[3px] ring-[color:var(--rf-field-raised)] transition-colors duration-300 group-hover:ring-[color:var(--rf-field-hover)]">
        <ShieldCheck size={14} strokeWidth={2.5} aria-hidden />
      </span>
    </span>
  );
}

/** The RuForge icon wearing the verified badge its signed installer earns, over a wall of the user's own pictures. */
export function StoreArt() {
  const wall = useArtWall();
  // Bundled pictures fill the wall past the user's own, and stand in for any of theirs that fail to load.
  const cells = [...wall, ...MOCK_WALL.map((src) => [src])].slice(0, WALL_SIZE);
  return (
    <span className="absolute inset-0 flex items-center justify-center overflow-hidden">
      <span className="absolute inset-0 grid auto-rows-fr grid-cols-3 gap-1">
        {cells.map((src, i) => (
          <FallbackImg
            key={src.join("|")}
            src={src}
            local={i < wall.length}
            className="size-full min-h-0 rounded-[6px] object-cover"
            fallback={<img src={MOCK_WALL[i]} alt="" draggable={false} className="size-full min-h-0 rounded-[6px] object-cover" />}
          />
        ))}
      </span>
      <span className="absolute inset-0 bg-black/45" />
      <VerifiedIcon />
    </span>
  );
}
