import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useIntervalTick } from "@/hooks/useIntervalTick";
import { localImageSrc } from "@/lib/localImageSrc";
import { Heart } from "lucide-react";
import { BackButton } from "../ui/BackButton";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { bestCoverPath } from "@/mediaKind";
import type { MediaFile } from "@/types";
import { cn } from "@/lib/utils";
import { openExplorerForLogin } from "@/lib/openExplorerForLogin";
import { sanitizeYoutubeAvatarUrl } from "@/lib/youtubeAvatarUrl";
import { formatYoutubeHandleLabel, youtubeProfileHoverLabel } from "@/lib/youtubeProfileSession";
import { ProfileAchievementsRow } from "@/components/achievements/ProfileAchievementsRow";
import { fileMatchesArtistKey } from "./musicArtist";
import { LikedSongsCover } from "./LikedSongsCover";
import { resolveLikedFiles } from "./musicLikedTracks";
import { getRecentHistory } from "./musicPlayHistory";
import {
  SEVEN_DAYS_MS,
  formatListenDuration,
  getStatsSince,
  getTopArtists,
  getTopTracks,
  getTotalListenTimeSec,
  getTotalPlayCount,
} from "./musicListenStats";
import { refreshListenSnapshot, useListenSnapshotReady, useListenSnapshotRevision } from "@/lib/musicListenSnapshot";
import { GlanceStat, StatPulse } from "./profile/GlanceStat";
import { RecentChip } from "./profile/RecentChip";
import { SpotlightArtist } from "./profile/SpotlightArtist";
import { SpotlightTrack } from "./profile/SpotlightTrack";
import { resolveStatFile, useStatsMediaLookup, type MediaLookup } from "./stats/statsLookup";
import { musicQueueSource } from "./musicQueueSource";
import { MusicRowContextMenu, type MusicRowContextMenuState } from "./MusicRowContextMenu";
import { EdgeSquishScroll } from "@/components/ui/EdgeSquishScroll";

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2
      className="text-lg font-bold tracking-tight mb-4"
      style={{ color: "var(--music-text-primary)" }}
    >
      {children}
    </h2>
  );
}

function coverForPath(path: string | null, lookup: MediaLookup): string | null {
  if (!path) return null;
  const file = lookup.byPath.get(path);
  return file ? bestCoverPath(file) : null;
}

function HighlightsLoading() {
  return (
    <ProfileScrollRow title="Your highlights">
      {[0, 1].map((i) => (
        <div key={i} className="flex flex-col gap-3 shrink-0 w-[8.5rem] sm:w-[9.5rem]" aria-hidden>
          <StatPulse className={cn("w-full", i === 0 ? "aspect-square rounded-[var(--r-media,16px)]" : "h-[5.25rem] sm:h-[5.75rem] w-[5.25rem] sm:w-[5.75rem] rounded-full mx-auto")} />
          <div className="px-0.5 flex flex-col gap-1.5 items-start">
            <StatPulse className="h-2.5 w-14" />
            <StatPulse className="h-3 w-24" />
            <StatPulse className="h-2.5 w-20" />
          </div>
        </div>
      ))}
    </ProfileScrollRow>
  );
}

function ProfileScrollRow({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <SectionLabel>{title}</SectionLabel>
      <EdgeSquishScroll contentClassName="gap-5 sm:gap-6 pb-2">
        {children}
      </EdgeSquishScroll>
    </section>
  );
}

type Props = {
  onBack?: () => void;
};

export function MusicProfileView({ onBack }: Props) {
  const profile = useRuforgeStore((s) => s.youtubeExplorerProfile);
  const sessionStatus = useRuforgeStore((s) => s.youtubeSessionStatus);
  const openMusicStats = useRuforgeStore((s) => s.openMusicStats);
  const openMusicLiked = useRuforgeStore((s) => s.openMusicLiked);
  const openMusicArtist = useRuforgeStore((s) => s.openMusicArtist);
  const playMusicQueue = useRuforgeStore((s) => s.playMusicQueue);
  const playingPath = useRuforgeStore((s) => s.playingFile?.path);
  const lookup = useStatsMediaLookup();
  const listenReady = useListenSnapshotReady();
  const listenRevision = useListenSnapshotRevision();
  const [menu, setMenu] = useState<MusicRowContextMenuState | null>(null);
  const tick = useIntervalTick(15000);

  useEffect(() => {
    void refreshListenSnapshot();
  }, []);

  const snapshot = useMemo(() => {
    void tick;
    void playingPath;
    void listenRevision;
    const week = getStatsSince(SEVEN_DAYS_MS);
    const likedFiles = resolveLikedFiles(lookup.audioFiles);
    return {
      allTimeListenSec: getTotalListenTimeSec(),
      allTimePlays: getTotalPlayCount(),
      week,
      topTrack: getTopTracks(1)[0] ?? null,
      topArtist: getTopArtists(1)[0] ?? null,
      recent: getRecentHistory().slice(0, 10),
      likedCount: likedFiles.length,
      libraryCount: lookup.audioFiles.length,
      likedFiles,
    };
  }, [lookup, playingPath, tick, listenRevision]);

  const avatarUrl = profile ? sanitizeYoutubeAvatarUrl(profile.avatarUrl) : null;
  const handleLabel = formatYoutubeHandleLabel(profile) ?? youtubeProfileHoverLabel(profile);
  const displayName = profile?.displayName?.trim() || "Your profile";
  const signedIn = sessionStatus === "signed-in" && !!profile;

  const heroCover = useMemo(() => {
    if (avatarUrl) return null;
    const top = snapshot.topTrack;
    if (top) return coverForPath(top.path, lookup);
    const liked = snapshot.likedFiles[0];
    return liked ? bestCoverPath(liked) : null;
  }, [avatarUrl, lookup, snapshot.likedFiles, snapshot.topTrack]);

  const playFile = (file: MediaFile) => {
    playMusicQueue(file, [file], musicQueueSource("track", file.name));
  };

  const likedSource = musicQueueSource("liked", "Liked Songs");
  const weekHint = snapshot.week.listenTimeSec > 0
    ? `${formatListenDuration(snapshot.week.listenTimeSec)} this week`
    : undefined;

  const openLikedFromProfile = () => openMusicLiked({ backTo: "profile" });

  const openSongMenu = (file: MediaFile, e: React.MouseEvent, playlist?: MediaFile[]) => {
    const list = playlist ?? [file];
    setMenu({
      context: { kind: "song", file },
      x: e.clientX,
      y: e.clientY,
      onPlay: () => playMusicQueue(file, list, musicQueueSource("track", file.name)),
    });
  };

  const openArtistMenu = (
    artistKey: string,
    displayName: string,
    e: React.MouseEvent,
    tracks: MediaFile[],
  ) => {
    setMenu({
      context: { kind: "artist", artistKey, displayName },
      x: e.clientX,
      y: e.clientY,
      onPlay: tracks.length > 0
        ? () => playMusicQueue(tracks[0]!, tracks, musicQueueSource("artist", displayName))
        : undefined,
    });
  };

  const accent = "var(--music-accent)";

  return (
    <div className="flex flex-col h-full overflow-y-auto rf-scrollbar" style={{ background: "var(--music-bg)" }}>
      <div className="relative shrink-0 overflow-hidden" style={{ minHeight: "240px" }}>
        {avatarUrl ? (
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: `url(${avatarUrl})`,
              backgroundSize: "cover",
              backgroundPosition: "center",
              filter: "blur(14px) brightness(0.28)",
              transform: "scale(1.1)",
            }}
            aria-hidden
          />
        ) : heroCover ? (
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: `url(${localImageSrc(heroCover)})`,
              backgroundSize: "cover",
              backgroundPosition: "center",
              filter: "blur(14px) brightness(0.28)",
              transform: "scale(1.1)",
            }}
            aria-hidden
          />
        ) : (
          <div
            className="absolute inset-0"
            style={{ background: "linear-gradient(135deg, #2a1018 0%, var(--music-bg) 100%)" }}
          />
        )}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: "linear-gradient(to bottom, transparent 10%, rgba(14,10,10,0.88) 70%, var(--music-bg) 100%)" }}
        />
        {onBack && (
          <BackButton
            onClick={onBack}
            tone="inherit"
            className="absolute top-3 left-3 z-20 text-[color:var(--music-text-primary)]"
          />
        )}
        <div className="relative z-10 flex flex-col items-center px-6 pt-14 pb-6 text-center">
          <div
            className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden shrink-0"
            style={{ boxShadow: "0 0 0 3px color-mix(in srgb, var(--music-accent) 35%, transparent)" }}
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div
                className="flex h-full w-full items-center justify-center text-2xl font-bold"
                style={{ background: "var(--music-surface-raised)", color: "var(--music-text-muted)" }}
              >
                {displayName.charAt(0).toUpperCase()}
              </div>
            )}
          </div>
          <h1
            className="mt-4 font-bold tracking-tight leading-tight max-w-md"
            style={{ fontSize: "clamp(1.35rem, 3vw, 1.75rem)", color: "var(--music-text-primary)" }}
          >
            {signedIn ? displayName : "Local listener"}
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--music-text-secondary)" }}>
            {signedIn ? handleLabel : "Sign in to sync YouTube Music downloads"}
          </p>
          {!signedIn && (
            <button
              type="button"
              onClick={openExplorerForLogin}
              className="mt-3 px-4 py-2 text-sm font-semibold transition-opacity hover:opacity-90"
              style={{ background: "var(--music-accent)", color: "#fff", borderRadius: "var(--r-cta, 12px)" }}
            >
              Sign in with YouTube
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-12 px-8 sm:px-10 pb-14 max-w-4xl w-full mx-auto">
        <section>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            <GlanceStat
              label="Listened"
              value={formatListenDuration(snapshot.allTimeListenSec)}
              hint={weekHint}
              loading={!listenReady}
            />
            <GlanceStat
              label="Plays"
              value={snapshot.allTimePlays.toLocaleString()}
              hint={snapshot.week.playCount > 0 ? `${snapshot.week.playCount} this week` : undefined}
              loading={!listenReady}
            />
            <GlanceStat
              label="Liked"
              value={String(snapshot.likedCount)}
              labelTone={snapshot.likedCount > 0 ? accent : undefined}
              onClick={snapshot.likedCount > 0 ? openLikedFromProfile : undefined}
            />
            <GlanceStat
              label="In library"
              value={String(snapshot.libraryCount)}
            />
          </div>
        </section>

        <ProfileAchievementsRow />

        {!listenReady && <HighlightsLoading />}

        {listenReady && (snapshot.topTrack || snapshot.topArtist) && (
          <ProfileScrollRow title="Your highlights">
              {snapshot.topTrack && (() => {
                const topFile = resolveStatFile(snapshot.topTrack, lookup);
                return (
                  <SpotlightTrack
                    row={snapshot.topTrack}
                    lookup={lookup}
                    onPlay={playFile}
                    menuOpen={!!topFile && menu?.context.kind === "song" && menu.context.file.path === topFile.path}
                    onContextMenu={(e, file) => openSongMenu(file, e)}
                  />
                );
              })()}
              {snapshot.topArtist && (
                <SpotlightArtist
                  row={snapshot.topArtist}
                  lookup={lookup}
                  onOpen={openMusicArtist}
                  menuOpen={menu?.context.kind === "artist" && menu.context.artistKey === snapshot.topArtist.artistKey}
                  onContextMenu={(e) => {
                    const tracks = lookup.audioFiles.filter((f) => fileMatchesArtistKey(f, snapshot.topArtist!.artistKey));
                    openArtistMenu(snapshot.topArtist!.artistKey, snapshot.topArtist!.display, e, tracks);
                  }}
                />
              )}
          </ProfileScrollRow>
        )}

        {snapshot.likedCount > 0 && (
          <section>
            <div className="flex items-center justify-between gap-3 mb-1">
              <SectionLabel>Liked songs</SectionLabel>
              <button
                type="button"
                onClick={openLikedFromProfile}
                className="flex items-center gap-0.5 text-xs font-semibold transition-opacity hover:opacity-80 -mt-3 shrink-0"
                style={{ color: "var(--music-accent)" }}
              >
                Open playlist
              </button>
            </div>
            <button
              type="button"
              onClick={openLikedFromProfile}
              onContextMenu={(e) => {
                e.preventDefault();
                const files = snapshot.likedFiles;
                if (files.length === 0) return;
                setMenu({
                  context: { kind: "song", file: files[0]! },
                  x: e.clientX,
                  y: e.clientY,
                  onPlay: () => playMusicQueue(files[0]!, files, likedSource),
                });
              }}
              className="flex items-center gap-5 w-full text-left transition-opacity hover:opacity-90 rounded-[18px] px-4 py-4"
              style={{ background: "color-mix(in srgb, var(--music-surface) 88%, transparent)" }}
            >
              <div className="w-[4.5rem] h-[4.5rem] shrink-0 overflow-hidden rounded-[16px]">
                <LikedSongsCover className="w-full h-full" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold flex items-center gap-1.5" style={{ color: "var(--music-text-primary)" }}>
                  <Heart size={14} fill="var(--music-accent)" stroke="var(--music-accent)" />
                  {snapshot.likedCount} {snapshot.likedCount === 1 ? "track" : "tracks"}
                </p>
                <p className="text-xs mt-0.5" style={{ color: "var(--music-text-muted)" }}>
                  Saved on this device
                </p>
              </div>
            </button>
          </section>
        )}

        {listenReady && snapshot.recent.length > 0 && (
          <ProfileScrollRow title="Recently played">
              {snapshot.recent.map((entry) => {
                const file = resolveStatFile(entry, lookup);
                return (
                  <RecentChip
                    key={entry.identityKey}
                    entry={entry}
                    lookup={lookup}
                    onPlay={playFile}
                    menuOpen={!!file && menu?.context.kind === "song" && menu.context.file.path === file.path}
                    onContextMenu={(e, f) => openSongMenu(f, e)}
                  />
                );
              })}
          </ProfileScrollRow>
        )}

        <section className="pt-1">
          <button
            type="button"
            onClick={() => openMusicStats({ backTo: "profile" })}
            className="inline-flex items-center gap-2 text-sm font-semibold transition-opacity hover:opacity-80"
            style={{ color: "var(--music-accent)" }}
          >
            Open full stats
          </button>
        </section>
      </div>

      <MusicRowContextMenu menu={menu} onClose={() => setMenu(null)} />
    </div>
  );
}
