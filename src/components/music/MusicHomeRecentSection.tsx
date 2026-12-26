import { useMemo, useRef, useState } from "react";
import { useContainerVars, type ContainerSize } from "@/hooks/useContainerQuery";
import { Play } from "@/components/icons/blade/icons";
import { RecentIcon } from "@/components/icons/blade/BladeNextIcons";
import type { MediaFile } from "@/types";
import { coverPathChain } from "@/albumCoverPath";
import { buildRecentAddedFeed, buildRecentAddedGroups } from "@/lib/musicRecentGroups";
import { MusicShelf } from "./MusicShelf";
import { MUSIC_SHELF_GAP_RECENT_PX } from "./musicShelfGaps";
import { formatRelativePlayed } from "@/lib/musicRelativeTime";
import { musicTrackIdentityKey } from "./musicShelfDedup";
import { primaryArtist } from "./musicArtist";
import type { PlayHistoryEntry } from "./musicPlayHistory";
import { MusicAlbumCard } from "./MusicAlbumCard";
import { MusicQuickPickRow } from "./MusicQuickPickRow";
import { MusicRecentPlaylistCard } from "./MusicRecentPlaylistCard";
import type { MusicRowContextMenuState } from "./MusicRowContextMenu";
import { musicQueueSource, type MusicQueueSource } from "./musicQueueSource";
import { MusicPlaylistNavMenu, type MusicPlaylistNavMenuState } from "./MusicPlaylistNavMenu";
import { useMusicPlaylistRecords } from "./useMusicPlaylists";
import { useRuforgeStore } from "@/store/ruforgeStore";

type RecentTab = "added" | "listened";

type Props = {
  tracks: MediaFile[];
  historyEntries: PlayHistoryEntry[];
  quickPicks: MediaFile[];
  onPlayFile: (file: MediaFile, playlist?: MediaFile[], source?: MusicQueueSource | null) => void;
  onOpenAlbum: (artistKey: string, albumKey: string) => void;
  onPlayQuickPicks: () => void;
  setMenu: (menu: MusicRowContextMenuState | null) => void;
  menu: MusicRowContextMenuState | null;
};

function resolveHistoryFile(
  entry: PlayHistoryEntry,
  byPath: Map<string, MediaFile>,
  byIdentity: Map<string, MediaFile>,
): MediaFile | undefined {
  return byPath.get(entry.path) ?? byIdentity.get(entry.identityKey);
}

/** MediaFile.created is Unix seconds; relative formatter expects ms. */
function formatAddedAt(createdSec: number): string {
  return formatRelativePlayed(createdSec * 1000);
}

const space = (n: number) => `calc(var(--spacing) * ${n})`;
const cols = (n: number) => `repeat(${n}, minmax(0, 1fr))`;

/**
 * The section's former `@container` variants, keyed off its own width. Written as variables so a
 * breakpoint crossed mid-animation restyles the section without re-rendering every card in it.
 */
const recentVars = (cq: (size: ContainerSize) => boolean) => ({
  "--recent-px": space(cq("2xl") ? 7 : cq("lg") ? 5 : 3),
  "--recent-pt": space(cq("2xl") ? 10 : 8),
  "--recent-pb": space(cq("2xl") ? 10 : 7),
  "--recent-tab-gap": space(cq("2xl") ? 8 : 6),
  "--recent-title": cq("md") ? "var(--text-2xl)" : "var(--text-xl)",
  "--recent-title-lh": cq("md") ? "var(--text-2xl--line-height)" : "var(--text-xl--line-height)",
  "--recent-added-cols": cols(cq("3xl") ? 2 : 1),
  "--recent-listened-cols": cols(cq("5xl") ? 3 : cq("2xl") ? 2 : 1),
});

const layout = {
  shade:
    "rf-music-shelf-shade relative overflow-hidden rounded-[1.75rem] px-(--recent-px) pt-(--recent-pt) pb-(--recent-pb)",
  tabs: "flex flex-wrap items-baseline gap-x-(--recent-tab-gap) gap-y-2 mb-8 px-2",
  addedGrid: "grid gap-4 grid-cols-(--recent-added-cols)",
  listenedGrid: "grid gap-x-8 gap-y-2 grid-cols-(--recent-listened-cols)",
};
const titleSize = "text-(length:--recent-title) leading-(--recent-title-lh)";

export function MusicHomeRecentSection({
  tracks,
  historyEntries,
  quickPicks,
  onPlayFile,
  onOpenAlbum,
  onPlayQuickPicks,
  setMenu,
  menu,
}: Props) {
  const [activeTab, setActiveTab] = useState<RecentTab>("added");
  const [isAnimating, setIsAnimating] = useState(false);

  const added = useMemo(() => buildRecentAddedGroups(tracks), [tracks]);
  const addedFeed = useMemo(() => buildRecentAddedFeed(added), [added]);
  const openMusicPlaylist = useRuforgeStore((s) => s.openMusicPlaylist);
  const playlistRecords = useMusicPlaylistRecords();
  const recordByFolder = useMemo(
    () => new Map(playlistRecords.filter((r) => r.sourceFolder).map((r) => [r.sourceFolder!, r])),
    [playlistRecords],
  );
  const [playlistMenu, setPlaylistMenu] = useState<MusicPlaylistNavMenuState | null>(null);

  const lookup = useMemo(() => {
    const byPath = new Map<string, MediaFile>();
    const byIdentity = new Map<string, MediaFile>();
    for (const f of tracks) {
      byPath.set(f.path, f);
      byIdentity.set(musicTrackIdentityKey(f, primaryArtist), f);
    }
    return { byPath, byIdentity };
  }, [tracks]);

  const listened = useMemo(() => {
    const out: { file: MediaFile; playedAt: number }[] = [];
    const seen = new Set<string>();
    for (const entry of historyEntries) {
      const file = resolveHistoryFile(entry, lookup.byPath, lookup.byIdentity);
      if (!file) continue;
      const key = musicTrackIdentityKey(file, primaryArtist);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ file, playedAt: entry.playedAt });
      if (out.length >= 12) break;
    }
    return out;
  }, [historyEntries, lookup]);

  const hasAddedContent = addedFeed.length > 0 || added.albums.length > 0;
  const sectionRef = useRef<HTMLElement>(null);
  useContainerVars(sectionRef, true, recentVars);

  const switchTab = (tab: RecentTab) => {
    if (tab === activeTab) return;
    setIsAnimating(true);
    window.setTimeout(() => {
      setActiveTab(tab);
      setIsAnimating(false);
    }, 180);
  };

  return (
    <section ref={sectionRef} className="mt-2">
      <div
        className={layout.shade}
      >
        <div className={layout.tabs}>
          <button
            type="button"
            onClick={() => switchTab("added")}
            className={`${titleSize} tracking-tight transition-all duration-300 ease-out ${
              activeTab === "added"
                ? "font-bold scale-100"
                : "font-medium scale-95 hover:opacity-90"
            }`}
            style={{
              color: activeTab === "added" ? "var(--music-text-primary)" : "var(--music-text-muted)",
            }}
          >
            Recently added
          </button>
          <button
            type="button"
            onClick={() => switchTab("listened")}
            className={`${titleSize} tracking-tight transition-all duration-300 ease-out ${
              activeTab === "listened"
                ? "font-bold scale-100"
                : "font-medium scale-95 hover:opacity-90"
            }`}
            style={{
              color: activeTab === "listened" ? "var(--music-text-primary)" : "var(--music-text-muted)",
            }}
          >
            Recently listened
          </button>
        </div>

        <div
          className={`min-h-[12rem] transition-all duration-200 ease-out motion-reduce:transition-none ${
            isAnimating ? "opacity-0 scale-[0.98]" : "opacity-100 scale-100"
          }`}
        >
          {activeTab === "added" && (
            <div className="flex flex-col gap-10">
              {!hasAddedContent && (
                <p className="text-sm px-2" style={{ color: "var(--music-text-muted)" }}>
                  Nothing new in your library yet.
                </p>
              )}

              {addedFeed.length > 0 && (
                <div className={layout.addedGrid}>
                  {addedFeed.map((item) => {
                    if (item.kind === "playlist") {
                      const pl = item.group;
                      const record = recordByFolder.get(pl.folderKey);
                      return (
                        <MusicRecentPlaylistCard
                          key={`pl:${pl.folderKey}`}
                          title={record?.title ?? pl.title}
                          tracks={pl.tracks}
                          drag={{ kind: "playlist", title: record?.title ?? pl.title, tracks: pl.tracks, recordId: record?.id }}
                          onClick={() => record ? openMusicPlaylist(record.id) : onPlayFile(
                            pl.tracks[0]!,
                            pl.tracks,
                            musicQueueSource("playlist", pl.title),
                          )}
                          onContextMenu={(e) =>
                            record ? setPlaylistMenu({
                              record,
                              tracks: pl.tracks,
                              coverFile: null,
                              x: e.clientX,
                              y: e.clientY,
                            }) : setMenu({
                              context: { kind: "song", file: pl.tracks[0]! },
                              x: e.clientX,
                              y: e.clientY,
                              onPlay: () => onPlayFile(
                                pl.tracks[0]!,
                                pl.tracks,
                                musicQueueSource("playlist", pl.title),
                              ),
                            })
                          }
                        />
                      );
                    }

                    const file = item.file;
                    return (
                      <MusicRecentPlaylistCard
                        key={`song:${file.path}`}
                        title={file.name}
                        tracks={[file]}
                        metaLabel={formatAddedAt(file.created)}
                        onClick={() => onPlayFile(
                          file,
                          [file],
                          musicQueueSource("track", file.name),
                        )}
                        onContextMenu={(e) =>
                          setMenu({
                            context: { kind: "song", file },
                            x: e.clientX,
                            y: e.clientY,
                            onPlay: () => onPlayFile(
                              file,
                              [file],
                              musicQueueSource("track", file.name),
                            ),
                          })
                        }
                      />
                    );
                  })}
                </div>
              )}

              {added.albums.length > 0 && (
                <div>
                  <div className="flex items-center gap-3 mb-5 px-2">
                    <h3
                      className="text-sm font-semibold tracking-widest uppercase shrink-0"
                      style={{ color: "var(--music-text-muted)" }}
                    >
                      Albums
                    </h3>
                    <div
                      className="h-px flex-grow rounded-full min-w-8"
                      style={{ background: "rgba(255, 255, 255, 0.06)" }}
                    />
                  </div>
                  <MusicShelf gap={MUSIC_SHELF_GAP_RECENT_PX}>
                    {added.albums.map((a) => {
                      return (
                      <MusicAlbumCard
                        key={`${a.artistKey}::${a.albumKey}`}
                        title={a.album}
                        subtitle={a.artist}
                        covers={coverPathChain(a.tracks[0]!)}
                        tracks={a.tracks}
                        onClick={() => onOpenAlbum(a.artistKey, a.albumKey)}
                        onContextMenu={(e) =>
                          setMenu({
                            context: {
                              kind: "album",
                              artistKey: a.artistKey,
                              albumKey: a.albumKey,
                              displayName: a.album,
                              artistName: a.artist,
                            },
                            x: e.clientX,
                            y: e.clientY,
                            onPlay:
                              a.tracks.length > 0
                                ? () => onPlayFile(
                                    a.tracks[0]!,
                                    a.tracks,
                                    musicQueueSource("album", a.album),
                                  )
                                : undefined,
                          })
                        }
                      />
                      );
                    })}
                  </MusicShelf>
                </div>
              )}
            </div>
          )}

          {activeTab === "listened" && (
            <div>
              {listened.length > 0 ? (
                <div className={layout.listenedGrid}>
                  {listened.map(({ file, playedAt }) => (
                    <MusicQuickPickRow
                      key={file.path}
                      file={file}
                      variant="glass"
                      metaLabel={formatRelativePlayed(playedAt)}
                      menuOpen={menu?.context.kind === "song" && menu.context.file.path === file.path}
                      onClick={() => onPlayFile(
                        file,
                        listened.map((x) => x.file),
                        musicQueueSource("recent", "Recently listened"),
                      )}
                      onContextMenu={(e) =>
                        setMenu({
                          context: { kind: "song", file },
                          x: e.clientX,
                          y: e.clientY,
                          onPlay: () => onPlayFile(
                            file,
                            listened.map((x) => x.file),
                            musicQueueSource("recent", "Recently listened"),
                          ),
                        })
                      }
                    />
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-16 text-center px-4">
                  <div
                    className="w-20 h-20 mb-5 rounded-full flex items-center justify-center"
                    style={{ background: "rgba(255,255,255,0.03)" }}
                  >
                    <span className="flex" style={{ color: "var(--music-text-muted)", opacity: 0.5 }}>
                      <RecentIcon size={36} />
                    </span>
                  </div>
                  <p className="text-lg font-medium tracking-tight" style={{ color: "var(--music-text-secondary)" }}>
                    Quiet around here.
                  </p>
                  <p className="text-sm mt-2 mb-6" style={{ color: "var(--music-text-muted)" }}>
                    You have not played anything recently.
                  </p>
                  {quickPicks.length > 0 && (
                    <button
                      type="button"
                      onClick={onPlayQuickPicks}
                      className="inline-flex items-center gap-2 text-sm font-semibold px-6 py-3 rounded-full transition-[scale,opacity] duration-200 hover:opacity-90 active:scale-[0.98]"
                      style={{
                        background: "var(--music-text-primary)",
                        color: "var(--music-bg)",
                      }}
                    >
                      <Play className="w-4 h-4" />
                      Play Quick picks
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      <MusicPlaylistNavMenu menu={playlistMenu} onClose={() => setPlaylistMenu(null)} />
    </section>
  );
}
