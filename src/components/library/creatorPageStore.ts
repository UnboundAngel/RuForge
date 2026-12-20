import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { isYoutubeChannelId } from "@/lib/musicExploreTracks";
import { creatorTabs, type CreatorTab } from "./creatorSections";

export type CreatorRef = { channelId: string; channel: string };

export type CreatorTabCounts = Partial<Record<CreatorTab, number>>;

/**
 * The title bar strip renders these tabs while a creator is open, so the page owns no second tab row.
 * A tag page (`tagId`) shares this store so only one library page is open at a time.
 */
export const useCreatorPage = keepAcrossHmr(import.meta.hot, () => create<{
  creator: CreatorRef | null;
  tagId: string | null;
  tab: CreatorTab;
  tabs: CreatorTab[];
  counts: CreatorTabCounts;
}>(() => ({ creator: null, tagId: null, tab: "home", tabs: ["home", "videos"], counts: {} })));

export function openCreatorPage(channelId: string, channel: string): void {
  // Creator pages live in the video library; a channel link on a game page has to leave Games to show one.
  const app = useRuforgeStore.getState();
  if (app.activeTab === "games") app.setActiveTab("media");
  const current = useCreatorPage.getState().creator;
  if (current?.channelId === channelId) return;
  // Seed the strip with the tabs this kind of creator ends on, so an X uploader never flashes Home and Videos.
  const tabs = creatorTabs({ downloaded: 0, playlists: 0, youtube: isYoutubeChannelId(channelId) });
  useCreatorPage.setState({
    creator: { channelId, channel: channel.trim() },
    tagId: null,
    tab: tabs[0],
    tabs,
    counts: {},
  });
}

export function closeCreatorPage(): void {
  if (useCreatorPage.getState().creator) useCreatorPage.setState({ creator: null });
}

export function openTagPage(tagId: string): void {
  if (useCreatorPage.getState().tagId === tagId) return;
  useCreatorPage.setState({ tagId, creator: null });
}

/** Back to the library home from a creator or tag page. */
export function closeLibraryPage(): void {
  const s = useCreatorPage.getState();
  if (s.creator || s.tagId) useCreatorPage.setState({ creator: null, tagId: null });
}

export function setCreatorTab(tab: CreatorTab): void {
  useCreatorPage.setState({ tab });
}

export function publishCreatorTabs(tabs: CreatorTab[], counts: CreatorTabCounts): void {
  const s = useCreatorPage.getState();
  const same =
    s.tabs.length === tabs.length &&
    s.tabs.every((t, i) => t === tabs[i]) &&
    tabs.every((t) => s.counts[t] === counts[t]);
  if (!same) useCreatorPage.setState({ tabs, counts });
}

const CREATOR_TAB_LABELS: Record<CreatorTab, string> = {
  home: "Home",
  videos: "Videos",
  downloaded: "Downloaded",
  playlists: "Playlists",
};

/** Title bar strip rows while a creator or tag page is open (a tag page has none); null on library home. */
export function useLibraryPageStripTabs() {
  const open = useCreatorPage((s) => (s.creator ? "creator" : s.tagId ? "tag" : null));
  const tab = useCreatorPage((s) => s.tab);
  const tabs = useCreatorPage((s) => s.tabs);
  const counts = useCreatorPage((s) => s.counts);
  if (open !== "creator") return open && [];
  const active = tabs.includes(tab) ? tab : tabs[0];
  return tabs.map((t) => ({
    id: t,
    label: CREATOR_TAB_LABELS[t],
    count: counts[t],
    active: active === t,
    pick: () => setCreatorTab(t),
  }));
}
