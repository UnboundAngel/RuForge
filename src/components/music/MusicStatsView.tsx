import { useEffect, useMemo, useState } from "react";
import { useIntervalTick } from "@/hooks/useIntervalTick";
import { localImageSrc } from "@/lib/localImageSrc";
import { Play } from "lucide-react";
import { BackButton } from "../ui/BackButton";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { MediaFile } from "@/types";
import {
  SEVEN_DAYS_MS,
  formatListenDuration,
  getStatsSince,
  getTopArtists,
  getTopArtistsSince,
  getTopTracks,
  getTopTracksSince,
  getTotalListenTimeSec,
  getTotalPlayCount,
  type ListenStat,
} from "./musicListenStats";
import { refreshListenSnapshot, useListenSnapshotReady, useListenSnapshotRevision } from "@/lib/musicListenSnapshot";
import { musicQueueSource } from "./musicQueueSource";
import { MusicRowContextMenu, type MusicRowContextMenuState } from "./MusicRowContextMenu";
import { ArtistTile } from "./stats/ArtistTile";
import { CompactTrackRow } from "./stats/CompactTrackRow";
import { TopTrackCard } from "./stats/TopTrackCard";
import { artistTracks, coverForStat, resolveStatFile, useStatsMediaLookup } from "./stats/statsLookup";
import { EdgeSquishScroll } from "@/components/ui/EdgeSquishScroll";

const CONTENT_PAD = "px-8 sm:px-10";
const CONTENT_WIDTH = "max-w-4xl w-full mx-auto";

function StatsSectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2
      className="text-lg sm:text-xl font-bold tracking-tight mb-4"
      style={{ color: "var(--music-text-primary)" }}
    >
      {children}
    </h2>
  );
}

function StatsHeroBackdrop({ covers }: { covers: string[] }) {
  if (covers.length === 0) return null;
  return (
    <div className="absolute inset-0 flex overflow-hidden" aria-hidden>
      {covers.map((c) => (
        <div key={c} className="flex-1 min-w-0">
          <img src={localImageSrc(c)} alt="" className="w-full h-full" style={{ objectFit: "cover" }} />
        </div>
      ))}
    </div>
  );
}

type Props = {
  onBack?: () => void;
};

export function MusicStatsView({ onBack }: Props) {
  const playingPath = useRuforgeStore((s) => s.playingFile?.path);
  const musicDetail = useRuforgeStore((s) => s.musicDetail);
  const playMusicQueue = useRuforgeStore((s) => s.playMusicQueue);
  const openMusicArtist = useRuforgeStore((s) => s.openMusicArtist);
  const openMusicSong = useRuforgeStore((s) => s.openMusicSong);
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
    return {
      allTime: {
        listenTimeSec: getTotalListenTimeSec(),
        playCount: getTotalPlayCount(),
      },
      week,
      topTracks: getTopTracks(10),
      topArtists: getTopArtists(10),
      weekTracks: getTopTracksSince(10, SEVEN_DAYS_MS),
      weekArtists: getTopArtistsSince(10, SEVEN_DAYS_MS),
    };
  }, [playingPath, tick, listenRevision]);

  const heroCovers = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const row of snapshot.topTracks) {
      const cover = coverForStat(row, lookup);
      if (!cover || seen.has(cover)) continue;
      seen.add(cover);
      out.push(cover);
      if (out.length >= 3) break;
    }
    return out;
  }, [snapshot.topTracks, lookup]);

  const heroInsight = useMemo(() => {
    const topTrack = snapshot.topTracks[0];
    const topArtist = snapshot.topArtists[0];
    if (topTrack?.title && topArtist?.display) {
      return `${topTrack.title} and ${topArtist.display} lead your rotation on this device.`;
    }
    if (topTrack?.title) {
      return `${topTrack.title} is your most played track here.`;
    }
    if (topArtist?.display) {
      return `${topArtist.display} is your most played artist here.`;
    }
    return "Rankings from listen history in your local library.";
  }, [snapshot.topArtists, snapshot.topTracks]);

  const statsSource = musicQueueSource("stats", "Stats");

  const playStatFile = (file: MediaFile) => {
    playMusicQueue(file, [file], statsSource);
  };

  const playStatPlaylist = (rows: ListenStat[]) => {
    const files = rows
      .map((r) => resolveStatFile(r, lookup))
      .filter((f): f is MediaFile => !!f);
    if (files.length === 0) return;
    playMusicQueue(files[0]!, files, statsSource);
  };

  const openSongMenu = (file: MediaFile, e: React.MouseEvent, playlist?: ListenStat[]) => {
    const files = playlist
      ? playlist.map((r) => resolveStatFile(r, lookup)).filter((f): f is MediaFile => !!f)
      : [file];
    setMenu({
      context: { kind: "song", file },
      x: e.clientX,
      y: e.clientY,
      onPlay: () => playMusicQueue(file, files.length > 0 ? files : [file], statsSource),
    });
  };

  const openArtistMenu = (
    artistKey: string,
    displayName: string,
    e: React.MouseEvent,
  ) => {
    const tracks = artistTracks(artistKey, lookup);
    setMenu({
      context: { kind: "artist", artistKey, displayName },
      x: e.clientX,
      y: e.clientY,
      onPlay: tracks.length > 0
        ? () => playMusicQueue(tracks[0]!, tracks, statsSource)
        : undefined,
    });
  };

  const isSongMenuOpen = (file: MediaFile | undefined) =>
    !!file && menu?.context.kind === "song" && menu.context.file.path === file.path;

  const hasAnyStats =
    snapshot.allTime.listenTimeSec > 0
    || snapshot.allTime.playCount > 0
    || snapshot.topTracks.length > 0;

  const showWeekLists =
    snapshot.week.listenTimeSec > 0
    && (snapshot.weekTracks.length > 0 || snapshot.weekArtists.length > 0);

  const handleBack = () => {
    if (musicDetail?.kind === "stats" && musicDetail.backTo === "profile") {
      useRuforgeStore.setState({ musicDetail: { kind: "profile" } });
      return;
    }
    onBack?.();
  };

  if (!listenReady) {
    return (
      <div className="flex flex-col h-full" aria-busy aria-label="Loading listening stats">
        {onBack && (
          <BackButton
            onClick={handleBack}
            tone="inherit"
            className="shrink-0 px-6 py-3 text-[color:var(--music-text-secondary)]"
          />
        )}
        <div className="flex flex-1 flex-col gap-6 px-8 sm:px-10 pt-10 pb-14 max-w-4xl w-full mx-auto">
          <div className="flex flex-col gap-3">
            <div className="h-10 w-56 animate-pulse rounded-md" style={{ background: "rgba(255,255,255,0.1)" }} />
            <div className="h-4 w-80 max-w-full animate-pulse rounded-md" style={{ background: "rgba(255,255,255,0.08)" }} />
            <div className="h-3 w-64 max-w-full animate-pulse rounded-md" style={{ background: "rgba(255,255,255,0.06)" }} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-2xl"
                style={{ background: "rgba(255,255,255,0.06)" }}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!hasAnyStats) {
    return (
      <div className="flex flex-col h-full">
        {onBack && (
          <BackButton
            onClick={handleBack}
            tone="inherit"
            className="shrink-0 px-6 py-3 text-[color:var(--music-text-secondary)]"
          />
        )}
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
          <p className="text-sm" style={{ color: "var(--music-text-muted)" }}>
            nothing tracked yet. play a song and your stats will show up here.
          </p>
        </div>
      </div>
    );
  }

  const topThree = snapshot.topTracks.slice(0, 3);
  const restTracks = snapshot.topTracks.slice(3);

  const heroSummaryParts = [
    `${formatListenDuration(snapshot.allTime.listenTimeSec)} listened, ${snapshot.allTime.playCount.toLocaleString()} plays all time`,
  ];
  if (snapshot.week.listenTimeSec > 0) {
    heroSummaryParts.push(`${formatListenDuration(snapshot.week.listenTimeSec)} this week`);
  }
  const heroSummary = heroSummaryParts.join(". ");

  return (
    <div className="flex flex-col h-full overflow-y-auto rf-scrollbar" style={{ background: "var(--music-bg)" }}>
      <div className="relative shrink-0 overflow-hidden" style={{ minHeight: "200px" }}>
        {heroCovers.length > 0 ? (
          <div
            className="absolute inset-0"
            style={{ filter: "blur(11px) brightness(0.28)", transform: "scale(1.06)" }}
          >
            <StatsHeroBackdrop covers={heroCovers} />
          </div>
        ) : (
          <div
            className="absolute inset-0"
            style={{ background: "linear-gradient(135deg, #2a1018 0%, var(--music-bg) 100%)" }}
          />
        )}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: "linear-gradient(to bottom, transparent 15%, rgba(14,10,10,0.82) 72%, var(--music-bg) 100%)" }}
        />
        {onBack && (
          <BackButton
            onClick={handleBack}
            tone="inherit"
            className="absolute top-3 left-3 z-20 text-[color:var(--music-text-primary)]"
          />
        )}
        <div className={`relative z-10 flex flex-col justify-end pt-16 pb-6 min-h-[200px] ${CONTENT_WIDTH} ${CONTENT_PAD}`}>
          <h1
            className="font-bold leading-none tracking-tight"
            style={{
              fontSize: "clamp(2rem, 5vw, 2.75rem)",
              color: "var(--music-text-primary)",
            }}
          >
            Listening stats
          </h1>
          <p
            className="text-sm font-medium mt-2.5 max-w-xl leading-relaxed"
            style={{ color: "var(--music-text-secondary)" }}
          >
            {heroInsight}
          </p>
          <p
            className="text-xs mt-2 max-w-xl leading-relaxed tabular-nums"
            style={{ color: "var(--music-text-muted)" }}
          >
            {heroSummary}
          </p>
        </div>
      </div>

      <div className={`flex flex-col gap-12 pb-14 ${CONTENT_WIDTH} ${CONTENT_PAD}`}>
        {topThree.length > 0 && (
          <section>
            <StatsSectionTitle>All-time top tracks</StatsSectionTitle>
            <EdgeSquishScroll contentClassName="items-end gap-5 sm:gap-6 pb-2">
              {topThree.map((row, i) => {
                const file = resolveStatFile(row, lookup);
                return (
                  <TopTrackCard
                    key={row.identityKey}
                    rank={i + 1}
                    row={row}
                    lookup={lookup}
                    hero={i === 0}
                    onPlay={playStatFile}
                    onOpen={openMusicSong}
                    menuOpen={isSongMenuOpen(file)}
                    onContextMenu={(e, f) => openSongMenu(f, e, topThree)}
                  />
                );
              })}
            </EdgeSquishScroll>
            {restTracks.length > 0 && (
              <EdgeSquishScroll className="mt-6" contentClassName="gap-4 sm:gap-5 pb-2">
                {restTracks.map((row, i) => {
                  const file = resolveStatFile(row, lookup);
                  return (
                    <TopTrackCard
                      key={row.identityKey}
                      rank={i + 4}
                      row={row}
                      lookup={lookup}
                      onPlay={playStatFile}
                      onOpen={openMusicSong}
                      menuOpen={isSongMenuOpen(file)}
                      onContextMenu={(e, f) => openSongMenu(f, e, snapshot.topTracks)}
                    />
                  );
                })}
              </EdgeSquishScroll>
            )}
            {topThree.length >= 2 && (
              <button
                type="button"
                onClick={() => playStatPlaylist(topThree)}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold transition-opacity hover:opacity-90"
                style={{
                  background: "var(--music-accent)",
                  color: "#fff",
                  borderRadius: "var(--r-cta, 12px)",
                }}
              >
                <Play size={14} fill="currentColor" />
                Play top {topThree.length}
              </button>
            )}
          </section>
        )}

        {snapshot.topArtists.length > 0 && (
          <section>
            <StatsSectionTitle>All-time top artists</StatsSectionTitle>
            <EdgeSquishScroll contentClassName="gap-6 sm:gap-7 pb-2">
              {snapshot.topArtists.map((row, i) => (
                <ArtistTile
                  key={row.artistKey}
                  rank={i + 1}
                  row={row}
                  lookup={lookup}
                  onOpen={openMusicArtist}
                  menuOpen={menu?.context.kind === "artist" && menu.context.artistKey === row.artistKey}
                  onContextMenu={(e) => openArtistMenu(row.artistKey, row.display, e)}
                />
              ))}
            </EdgeSquishScroll>
          </section>
        )}

        {showWeekLists && (
          <>
            {snapshot.weekTracks.length > 0 && (
              <section>
                <StatsSectionTitle>Top tracks this week</StatsSectionTitle>
                <div className="flex flex-col gap-0.5">
                  {snapshot.weekTracks.map((row, i) => {
                    const file = resolveStatFile(row, lookup);
                    return (
                      <CompactTrackRow
                        key={row.identityKey}
                        rank={i + 1}
                        row={row}
                        lookup={lookup}
                        onPlay={playStatFile}
                        onOpen={openMusicSong}
                        menuOpen={isSongMenuOpen(file)}
                        onContextMenu={(e, f) => openSongMenu(f, e, snapshot.weekTracks)}
                      />
                    );
                  })}
                </div>
              </section>
            )}

            {snapshot.weekArtists.length > 0 && (
              <section>
                <StatsSectionTitle>Top artists this week</StatsSectionTitle>
                <EdgeSquishScroll contentClassName="gap-6 sm:gap-7 pb-2">
                  {snapshot.weekArtists.map((row, i) => (
                    <ArtistTile
                      key={row.artistKey}
                      rank={i + 1}
                      row={row}
                      lookup={lookup}
                      onOpen={openMusicArtist}
                      menuOpen={menu?.context.kind === "artist" && menu.context.artistKey === row.artistKey}
                      onContextMenu={(e) => openArtistMenu(row.artistKey, row.display, e)}
                    />
                  ))}
                </EdgeSquishScroll>
              </section>
            )}
          </>
        )}
      </div>

      <MusicRowContextMenu menu={menu} onClose={() => setMenu(null)} />
    </div>
  );
}
