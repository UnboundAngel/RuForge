import { invoke } from "@tauri-apps/api/core";
import type { FeedVideo } from "@/components/library/youtubeFeed";

/** YouTube search with the game name in front. Shorts, live, upcoming and playlists are already dropped. */
export function gameVideoSearch(
  gameName: string,
  query: string,
  limit?: number,
  resultsSp?: string,
): Promise<FeedVideo[]> {
  return invoke<FeedVideo[]>("game_video_search", { gameName, query, limit, resultsSp });
}
