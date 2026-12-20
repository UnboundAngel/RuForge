import { invoke } from "@tauri-apps/api/core";

/** A cold library can name dozens of channels at once; YouTube throttles a burst of page loads. */
const MAX_AVATAR_FETCHES = 4;
const avatarRequests = new Map<string, Promise<string | null>>();
let activeFetches = 0;
const waiting: (() => void)[] = [];

async function withFetchSlot<T>(task: () => Promise<T>): Promise<T> {
  if (activeFetches >= MAX_AVATAR_FETCHES) await new Promise<void>((resolve) => waiting.push(resolve));
  activeFetches += 1;
  try {
    return await task();
  } finally {
    activeFetches -= 1;
    waiting.shift()?.();
  }
}

export function channelAvatarPath(channelId: string): Promise<string | null> {
  let request = avatarRequests.get(channelId);
  if (!request) {
    request = withFetchSlot(() => invoke<string | null>("get_channel_avatar", { channelId })).catch(() => null);
    avatarRequests.set(channelId, request);
  }
  return request;
}
