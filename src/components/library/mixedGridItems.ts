import type { MediaFile } from "@/types";
import type { FeedVideo, MixedGridItem } from "./youtubeFeed";

export const asFeed = (videos: FeedVideo[]): MixedGridItem<MediaFile>[] => videos.map((video) => ({ kind: "feed", video }));
export const asFiles = (files: MediaFile[]): MixedGridItem<MediaFile>[] => files.map((file) => ({ kind: "file", file }));
