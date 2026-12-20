import { invoke } from "@tauri-apps/api/core";
import type { MusicBrowseResult, MusicPlaylistPage } from "@/lib/musicExploreTracks";
import type { MusicExploreShelfLink } from "@/lib/musicExplorePageContext";
import { throttleMusicExplorePageFetch } from "@/lib/ytdlpPageFetchThrottle";

export async function invokePlaylistItemsPage(
  url: string,
  offset: number,
  limit: number,
  browserCookies: string | null,
  cookieFile: string | null,
): Promise<MusicPlaylistPage> {
  await throttleMusicExplorePageFetch();
  return invoke<MusicPlaylistPage>("get_playlist_items_page", {
    url,
    offset,
    limit,
    browserCookies,
    cookieFile,
  });
}

export function mergeShelfLinksIntoBrowse(
  result: MusicBrowseResult,
  shelfLinks: MusicExploreShelfLink[],
): MusicBrowseResult {
  if (shelfLinks.length === 0) return result;
  const seen = new Set(result.playlists.map((p) => p.url.trim()));
  const playlists = [...result.playlists];
  for (const link of shelfLinks) {
    const linkUrl = link.url.trim();
    if (!linkUrl || seen.has(linkUrl)) continue;
    seen.add(linkUrl);
    playlists.push({
      id: linkUrl,
      title: link.title.trim() || linkUrl,
      url: linkUrl,
      thumbnail: result.thumbnail,
      trackCount: null,
    });
  }
  return {
    ...result,
    playlists,
    browseKind: playlists.length > 0 ? null : result.browseKind,
  };
}
