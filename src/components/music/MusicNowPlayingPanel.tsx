import {
  useEffect,
  useMemo,
  useState,
} from "react";
import { motion, useReducedMotion } from "framer-motion";
import { MoreHorizontal, PanelRightClose } from "lucide-react";
import { Icon } from "@iconify/react";

import type { MediaFile } from "@/types";
import { FallbackImg } from "@/components/ui/FallbackImg";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { cn } from "@/lib/utils";
import { primaryArtist } from "./musicArtist";
import { MusicLikeButton } from "./MusicLikeButton";
import { MusicLyricsView } from "./MusicLyricsView";
import { NpCard } from "./now-playing/NpCard";
import { RelatedSongTile } from "./now-playing/RelatedSongTile";
import { NextQueueRow } from "./now-playing/NextQueueRow";
import { useNowPlayingArtist } from "./now-playing/useNowPlayingArtist";
import { MusicRowContextMenu, type MusicRowContextMenuState } from "./MusicRowContextMenu";
import { HoverMarqueeText } from "./HoverMarqueeText";
import { EdgeSquishScroll } from "@/components/ui/EdgeSquishScroll";
import { buildCombinedQueuePaths } from "./musicQueueReorder";
import { MusicArtistAboutSheet } from "./MusicArtistAboutSheet";
import { MusicMissingCover } from "./MusicMissingCover";
import { useEntryFileIndex } from "./right-panel/useEntryFileIndex";
import { StateToggleButton } from "@/components/ui/StateToggleButton";
import { PANEL_HEADER_ROW, PANEL_TOGGLE } from "./right-panel/panelToggle";

const HEADER_EASE = [0.4, 0, 0.2, 1] as const;
const CREDITS_PREVIEW = 3;
/** Spotify-like About hero: wider than tall so square art crops top/bottom, never letterboxes. */
const ABOUT_ARTIST_ASPECT = "16 / 9";

type Props = {
  playingFile: MediaFile;
  coverSrc: string | null;
  title: string;
  artist: string;
  audioEl: HTMLAudioElement | null;
  effectivePlaylist: MediaFile[];
  playlistIndex: number;
  manualQueue: string[];
  onClose: () => void;
  onSeek: (t: number) => void;
  onPlay: (file: MediaFile) => void;
  onOpenQueue: () => void;
  onOpenArtist?: (artistKey: string) => void;
  /** Immersive expanded player: match pitch-black rail fill. */
  shellFrame?: boolean;
  onToggleExpand?: () => void;
};

export function MusicNowPlayingPanel({
  playingFile,
  coverSrc,
  title,
  artist,
  audioEl,
  effectivePlaylist,
  playlistIndex,
  manualQueue,
  onClose,
  onSeek,
  onPlay,
  onOpenQueue,
  onOpenArtist,
  shellFrame = false,
  onToggleExpand,
}: Props) {
  const reduceMotion = useReducedMotion() ?? false;
  const [hovered, setHovered] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [titleHovered, setTitleHovered] = useState(false);
  const [menu, setMenu] = useState<MusicRowContextMenuState | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const openMusicArtist = useRuforgeStore((s) => s.openMusicArtist);
  const {
    artistKey,
    artistInfo,
    artistTracks,
    relatedSongs,
    artistCoverCandidates,
    aboutCovers,
    artistDisplayName,
    artistBlurb,
    creditPeople,
  } = useNowPlayingArtist(playingFile, artist);
  const openArtist = () => {
    if (!artistKey) return;
    (onOpenArtist ?? openMusicArtist)(artistKey);
  };

  const pathToFile = useEntryFileIndex();

  const nextFile = useMemo(() => {
    const nextUpPaths = effectivePlaylist
      .slice(playlistIndex + 1, playlistIndex + 2)
      .map((f) => f.path);
    const combined = buildCombinedQueuePaths(manualQueue, nextUpPaths);
    const first = combined[0];
    if (!first) return null;
    return pathToFile.get(first) ?? effectivePlaylist.find((f) => f.path === first) ?? null;
  }, [effectivePlaylist, playlistIndex, manualQueue, pathToFile]);

  useEffect(() => {
    setScrolled(false);
  }, [playingFile.path]);

  const showChrome = hovered;
  const previewCredits = creditPeople.slice(0, CREDITS_PREVIEW);
  const hasMoreCredits = creditPeople.length > CREDITS_PREVIEW;

  return (
    <div
      className="relative flex h-full min-h-0 flex-col overflow-hidden"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
    >
      <div
        className={cn(PANEL_HEADER_ROW, "relative z-[2] gap-1 pl-2 transition-[box-shadow] duration-150")}
        style={{
          background: shellFrame ? "var(--music-bg)" : "var(--music-surface)",
          boxShadow: scrolled ? "0 8px 16px rgb(0 0 0 / 0.55)" : "none",
        }}
      >
        <p
          className="min-w-0 flex-1 truncate text-[13px] font-semibold"
          style={{ color: "var(--music-text-primary)" }}
        >
          {title}
        </p>

        <motion.div
          className="flex shrink-0 items-center gap-0.5"
          initial={false}
          animate={{
            opacity: showChrome ? 1 : 0,
            x: showChrome ? 0 : 8,
          }}
          transition={{
            duration: reduceMotion ? 0 : 0.2,
            ease: HEADER_EASE,
          }}
          style={{ pointerEvents: showChrome ? "auto" : "none" }}
        >
          <button
            type="button"
            className="rf-music-tooltip-anchor w-7 h-7 flex items-center justify-center opacity-70 hover:opacity-100 transition-opacity"
            style={{ color: "var(--music-text-secondary)" }}
            aria-label="More"
            data-tooltip="More"
            onClick={(e) => {
              setMenu({
                context: { kind: "song", file: playingFile },
                x: e.clientX,
                y: e.clientY,
                onPlay: () => onPlay(playingFile),
              });
            }}
          >
            <MoreHorizontal size={16} />
          </button>
          {onToggleExpand ? (
            <button
              type="button"
              onClick={onToggleExpand}
              className="rf-music-tooltip-anchor w-7 h-7 flex items-center justify-center opacity-70 hover:opacity-100 transition-opacity"
              style={{ color: "var(--music-text-secondary)" }}
              aria-label={shellFrame ? "Collapse player" : "Expand player"}
              data-tooltip={shellFrame ? "Collapse player" : "Expand player"}
            >
              <Icon
                icon={shellFrame ? "tabler:arrows-minimize" : "tabler:arrows-maximize"}
                width={16}
                height={16}
                aria-hidden
              />
            </button>
          ) : null}
        </motion.div>

        {/* Only fades: Minimize keeps its spot so it lines up with Expand on the minimized pill. */}
        <motion.span
          className="flex shrink-0"
          initial={false}
          animate={{ opacity: showChrome ? 1 : 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.2, ease: HEADER_EASE }}
        >
          <StateToggleButton label="Minimize panel" onClick={onClose} size="sm" className={PANEL_TOGGLE}>
            <PanelRightClose size={16} />
          </StateToggleButton>
        </motion.span>
      </div>

      <div
        className="rf-scrollbar rf-scrollbar-hover flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain px-3 pb-6"
        onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 2)}
      >
        <div className="flex flex-col gap-3">
        <div
          className="relative w-full shrink-0 overflow-hidden rounded-xl"
          style={{ aspectRatio: "1 / 1" }}
        >
          {coverSrc ? (
            <img
              src={coverSrc}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
              draggable={false}
            />
          ) : (
            <MusicMissingCover className="absolute inset-0 h-full w-full" />
          )}
        </div>

        <div
          className="flex shrink-0 items-start gap-2 px-0.5"
          onMouseEnter={() => setTitleHovered(true)}
          onMouseLeave={() => setTitleHovered(false)}
        >
          <div className="min-w-0 flex-1">
            <HoverMarqueeText
              text={title}
              active={titleHovered}
              className="text-[1.15rem] font-bold leading-tight tracking-tight text-[var(--music-text-primary)]"
              layoutKey={`${playingFile.path}:np-title`}
            />
            {artist ? (
              <button
                type="button"
                onClick={openArtist}
                disabled={!artistKey}
                className={cn(
                  "mt-1 block max-w-full truncate text-left text-[13px] border-0 bg-transparent p-0",
                  artistKey ? "hover:underline cursor-pointer" : "cursor-default",
                )}
                style={{ color: "var(--music-text-secondary)" }}
              >
                {artist}
              </button>
            ) : null}
          </div>
          <MusicLikeButton file={playingFile} size={18} />
        </div>

        <NpCard className="shrink-0 px-3 py-3">
          <MusicLyricsView
            variant="rail"
            mediaPath={playingFile.path}
            audioEl={audioEl}
            title={title}
            artist={artist || primaryArtist(playingFile.artist ?? playingFile.albumArtist ?? "")}
            onSeek={onSeek}
          />
        </NpCard>

        {relatedSongs.length > 0 ? (
          <div className="shrink-0">
            <p
              className="mb-2.5 px-0.5 text-[13px] font-bold"
              style={{ color: "var(--music-text-primary)" }}
            >
              Related songs
            </p>
            <EdgeSquishScroll>
              {relatedSongs.map((file) => (
                <RelatedSongTile key={file.path} file={file} onPlay={onPlay} />
              ))}
            </EdgeSquishScroll>
          </div>
        ) : null}

        {artistKey ? (
          <NpCard className="shrink-0" onClick={() => setAboutOpen(true)}>
            <div
              className="relative w-full overflow-hidden"
              style={{
                aspectRatio: ABOUT_ARTIST_ASPECT,
                background: "var(--music-surface)",
              }}
            >
              {/* Zoomed past letterboxed thumbs so side bars never show. */}
              <FallbackImg
                src={artistCoverCandidates}
                local
                className="absolute inset-0 block h-full w-full scale-[1.22] object-cover object-center"
                fallback={<MusicMissingCover className="absolute inset-0 h-full w-full" />}
              />
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(0,0,0,0.5) 0%, transparent 40%, transparent 70%, rgba(0,0,0,0.35) 100%)",
                }}
              />
              <p
                className="absolute left-3 top-2.5 text-[13px] font-bold"
                style={{ color: "var(--music-text-primary)" }}
              >
                About the artist
              </p>
            </div>
            <div className="px-3 py-3">
              <p
                className="truncate text-[15px] font-bold"
                style={{ color: "var(--music-text-primary)" }}
              >
                {artistDisplayName}
              </p>
              {artistBlurb ? (
                <p
                  className="mt-1 line-clamp-2 text-[12px] leading-relaxed"
                  style={{ color: "var(--music-text-muted)" }}
                >
                  {artistBlurb}
                </p>
              ) : null}
            </div>
          </NpCard>
        ) : null}

        {previewCredits.length > 0 ? (
          <NpCard className="shrink-0 px-3 py-3">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <p className="text-[13px] font-bold" style={{ color: "var(--music-text-primary)" }}>
                Credits
              </p>
              {artistKey ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openArtist();
                  }}
                  className="text-[11px] font-medium border-0 bg-transparent p-0 hover:underline"
                  style={{ color: "var(--music-text-muted)" }}
                >
                  Show all
                </button>
              ) : null}
            </div>
            <div className="flex flex-col gap-3">
              {previewCredits.map((person) => (
                <div key={person.name} className="min-w-0">
                  <p
                    className="truncate text-[13px] font-semibold"
                    style={{ color: "var(--music-text-primary)" }}
                  >
                    {person.name}
                  </p>
                  <p
                    className="truncate text-[11px]"
                    style={{ color: "var(--music-text-muted)" }}
                  >
                    {person.roles.join(" · ")}
                  </p>
                </div>
              ))}
            </div>
            {hasMoreCredits && artistKey ? (
              <p className="mt-2 text-[11px]" style={{ color: "var(--music-text-muted)" }}>
                And more on the artist page
              </p>
            ) : null}
          </NpCard>
        ) : null}

        {nextFile ? (
          <NpCard className="shrink-0 px-3 py-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-[13px] font-bold" style={{ color: "var(--music-text-primary)" }}>
                Next in queue
              </p>
              <button
                type="button"
                onClick={onOpenQueue}
                className="text-[11px] font-medium border-0 bg-transparent p-0 hover:underline"
                style={{ color: "var(--music-text-muted)" }}
              >
                Open queue
              </button>
            </div>
            <NextQueueRow
              file={nextFile}
              menuOpen={
                menu?.context.kind === "song" && menu.context.file.path === nextFile.path
              }
              onPlay={() => onPlay(nextFile)}
              onOpenArtist={(key) => (onOpenArtist ?? openMusicArtist)(key)}
              onContextMenu={(x, y) => {
                setMenu({
                  context: { kind: "song", file: nextFile },
                  x,
                  y,
                  onPlay: () => onPlay(nextFile),
                });
              }}
            />
          </NpCard>
        ) : null}
        </div>
      </div>

      <MusicRowContextMenu menu={menu} onClose={() => setMenu(null)} />
      {artistKey && (
        <MusicArtistAboutSheet
          open={aboutOpen}
          onClose={() => setAboutOpen(false)}
          artistName={artist || artistDisplayName}
          artistKey={artistKey}
          displayName={artistDisplayName}
          fallbackBlurb={artistInfo?.disambiguation ?? ""}
          coverImages={aboutCovers}
          artistTracks={artistTracks}
          onPlayTrack={onPlay}
          onViewSongs={() => {
            setAboutOpen(false);
            openArtist();
          }}
        />
      )}
    </div>
  );
}
