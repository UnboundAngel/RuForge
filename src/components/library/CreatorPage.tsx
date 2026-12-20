import { useEffect, useMemo, type ReactNode } from "react";
import { PageSwap } from "@/components/motion/PageSwap";
import type { MediaFile, PlaylistCollection } from "@/types";
import { watchedFromChannel } from "./channelShelf";
import { CreatorHeader } from "./CreatorHeader";
import { CreatorHome } from "./CreatorHome";
import { asFeed, asFiles } from "./mixedGridItems";
import { isYoutubeChannelId } from "@/lib/musicExploreTracks";
import {
  type CreatorRef,
  closeCreatorPage,
  publishCreatorTabs,
  setCreatorTab,
  useCreatorPage,
} from "./creatorPageStore";
import {
  type CreatorTab,
  creatorFiles,
  creatorPlaylists,
  creatorSections,
  creatorSiteName,
  creatorTabs,
} from "./creatorSections";
import { CreatorUploadsState } from "./CreatorUploadsState";
import { useChannelProfile } from "./useChannelProfile";
import { useChannelVideos } from "./useChannelVideos";
import type { MixedGridItem } from "./youtubeFeed";

export type CreatorGridRenderer = (
  items: MixedGridItem<MediaFile>[],
  cols?: number,
  opts?: { feedOpensInExplorer?: boolean; shelf?: boolean },
) => ReactNode;

export type CreatorPlaylistRenderer = (
  playlists: PlaylistCollection[],
  opts?: { shelf?: boolean },
) => ReactNode;

/** Loose downloads plus playlist items, once each: the creator page counts everything you own. */
function ownedFiles(
  files: MediaFile[],
  playlists: PlaylistCollection[],
): MediaFile[] {
  const seen = new Set<string>();
  const out: MediaFile[] = [];
  for (const file of [...files, ...playlists.flatMap((p) => p.items)]) {
    if (seen.has(file.path)) continue;
    seen.add(file.path);
    out.push(file);
  }
  return out;
}

/** A creator inside RuForge: their uploads play in Explorer, their downloads play here. */
export function CreatorPage({
  creator,
  files,
  playlists,
  libraryIds,
  columns,
  gridClass,
  renderGrid,
  renderPlaylists,
}: {
  creator: CreatorRef;
  files: MediaFile[];
  playlists: PlaylistCollection[];
  libraryIds: ReadonlySet<string>;
  columns: number;
  gridClass: string;
  renderGrid: CreatorGridRenderer;
  renderPlaylists: CreatorPlaylistRenderer;
}) {
  const { channelId, channel } = creator;
  const youtube = isYoutubeChannelId(channelId);
  const profile = useChannelProfile(youtube ? channelId : null);
  const { byChannel, status, history } = useChannelVideos(
    youtube ? [channelId] : [],
    youtube,
  );
  const state = status[channelId] ?? "loading";
  const recent = byChannel[channelId] ?? [];
  const own = useMemo(
    () => creatorFiles(ownedFiles(files, playlists), channelId, channel),
    [files, playlists, channelId, channel],
  );
  const theirPlaylists = useMemo(
    () => creatorPlaylists(playlists, channelId, channel),
    [playlists, channelId, channel],
  );
  const sections = useMemo(
    () =>
      creatorSections(
        recent,
        watchedFromChannel(history, channelId, channel),
        libraryIds,
      ),
    [recent, history, channelId, channel, libraryIds],
  );
  const tabs = creatorTabs({
    downloaded: own.length,
    playlists: theirPlaylists.length,
    youtube,
  });
  const picked = useCreatorPage((s) => s.tab);
  const tab = tabs.includes(picked) ? picked : tabs[0];
  const site = youtube ? null : creatorSiteName(own[0]?.source);
  const tabKey = tabs.join(",");
  const videoCount = sections.uploads.length;

  useEffect(() => {
    publishCreatorTabs(tabKey.split(",") as CreatorTab[], {
      videos: videoCount,
      downloaded: own.length,
      playlists: theirPlaylists.length,
    });
  }, [tabKey, videoCount, own.length, theirPlaylists.length]);

  // The title bar strip highlights the store's tab, so a page without Home has to say which tab it fell back to.
  useEffect(() => {
    if (picked !== tab) setCreatorTab(tab);
  }, [picked, tab]);

  useEffect(() => {
    const onMouseBack = (e: MouseEvent) => {
      if (e.button !== 3) return;
      e.preventDefault();
      closeCreatorPage();
    };
    window.addEventListener("mouseup", onMouseBack);
    return () => window.removeEventListener("mouseup", onMouseBack);
  }, []);

  const panel =
    tab === "videos" ? (
      <CreatorUploadsState
        channelId={channelId}
        status={state}
        count={sections.uploads.length}
        columns={columns}
        gridClass={gridClass}
      >
        {renderGrid(asFeed(sections.uploads), columns, {
          feedOpensInExplorer: true,
        })}
      </CreatorUploadsState>
    ) : tab === "downloaded" ? (
      renderGrid(asFiles(own), columns)
    ) : tab === "playlists" ? (
      renderPlaylists(theirPlaylists)
    ) : (
      <CreatorHome
        channelId={channelId}
        own={own}
        playlists={theirPlaylists}
        sections={sections}
        status={state}
        columns={columns}
        gridClass={gridClass}
        renderGrid={renderGrid}
        renderPlaylists={renderPlaylists}
      />
    );

  return (
    <div className="pt-16 pb-8">
      <CreatorHeader
        channelId={channelId}
        channel={channel}
        profile={profile}
        downloaded={own.length}
        youtube={youtube}
        site={site}
      />

      <PageSwap swapKey={tab}>{panel}</PageSwap>
    </div>
  );
}
