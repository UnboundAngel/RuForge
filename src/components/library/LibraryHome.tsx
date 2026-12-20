import { Fragment, type ReactNode } from "react";
import { FollowChannelButton } from "@/components/watchlist/FollowChannelButton";
import type { MediaFile } from "@/types";
import type { HomeSection } from "./homeSections";
import { openCreatorPage } from "./creatorPageStore";
import { ChannelAvatar } from "./VideoByline";
import { LibraryTagShelf } from "./tags/LibraryTagShelf";
import type { FeedVideo, MixedGridItem } from "./youtubeFeed";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useWatchlistStore } from "@/watchlist/watchlistStore";

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-5 flex items-center gap-3 text-xl font-bold tracking-tight text-stone-50">{children}</h2>;
}

const asItems = (files: MediaFile[]): MixedGridItem<MediaFile>[] => files.map((file) => ({ kind: "file", file }));

function ChannelHeading({ channel, channelId }: { channel: string; channelId: string | null }) {
  const body = (
    <>
      <ChannelAvatar channelId={channelId} channel={channel} className="h-8 w-8" />
      <span>
        More from <span className={channelId ? "transition-colors duration-150 group-hover/heading:text-[color:var(--accent)]" : ""}>{channel}</span>
      </span>
    </>
  );
  if (!channelId) return body;
  return (
    <button
      type="button"
      onClick={() => openCreatorPage(channelId, channel)}
      aria-label={`Open ${channel}'s page`}
      className="group/heading flex items-center gap-3 text-left"
    >
      {body}
    </button>
  );
}

function UnreadUploadCount({ videos }: { videos: FeedVideo[] }) {
  const unread = useWatchlistStore((s) => {
    const ids = new Set(videos.map((v) => v.videoId));
    return s.snapshot?.uploads.filter((u) => !u.seen && ids.has(u.videoId)).length ?? 0;
  });
  if (unread === 0) return null;
  return <span className="text-sm font-medium tabular-nums text-stone-500">{unread} new</span>;
}

/** The All tab as a YouTube-style home: video rows broken up by shelves of other shapes. */
export function LibraryHome({
  sections,
  columns,
  renderGrid,
  renderPlaylists,
}: {
  sections: HomeSection<MediaFile>[];
  columns: number;
  renderGrid: (items: MixedGridItem<MediaFile>[], columns: number) => ReactNode;
  renderPlaylists: () => ReactNode;
}) {
  const setGalleryFilter = useRuforgeStore((s) => s.setGalleryFilter);
  const tagShelfAt = Math.min(1, sections.length - 1);
  const renderSection = (section: HomeSection<MediaFile>) => {
    switch (section.kind) {
        case "grid":
          return (
            <section key={section.key}>
              {section.title ? <SectionTitle>{section.title}</SectionTitle> : null}
              {renderGrid(section.items, columns)}
            </section>
          );
        case "continue":
          return (
            <section key={section.key}>
              <SectionTitle>Continue watching</SectionTitle>
              {renderGrid(asItems(section.files), Math.max(2, columns - 1))}
            </section>
          );
        case "watchlist":
          return (
            <section key={section.key}>
              <SectionTitle>
                <span className="flex items-baseline gap-3">
                  New from channels you follow
                  <UnreadUploadCount videos={section.videos} />
                </span>
              </SectionTitle>
              {renderGrid(section.videos.map((video) => ({ kind: "feed", video })), columns)}
            </section>
          );
        case "playlists":
          return (
            <section key={section.key}>
              <SectionTitle>
                Your playlists
                <button
                  type="button"
                  onClick={() => setGalleryFilter("playlists")}
                  className="ml-auto text-sm font-medium text-stone-400 transition-colors duration-150 hover:text-[color:var(--accent)]"
                >
                  See all
                </button>
              </SectionTitle>
              {renderPlaylists()}
            </section>
          );
        case "channel":
          return (
            <section key={section.key}>
              <SectionTitle>
                <ChannelHeading channel={section.channel} channelId={section.channelId} />
                {section.channelId ? (
                  <FollowChannelButton channelId={section.channelId} channel={section.channel} className="ml-auto" />
                ) : null}
              </SectionTitle>
              {renderGrid(section.items, columns)}
            </section>
          );
    }
  };
  return (
    <div className="flex flex-col gap-14">
      {sections.length === 0 ? <LibraryTagShelf /> : null}
      {sections.map((section, index) => (
        <Fragment key={section.key}>
          {renderSection(section)}
          {index === tagShelfAt ? <LibraryTagShelf /> : null}
        </Fragment>
      ))}
    </div>
  );
}
