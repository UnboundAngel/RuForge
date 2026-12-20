import type { MediaFile } from "../types";

export const getArtistName = (file: MediaFile | null) => {
  if (!file) return "";
  if (file.downloadMetadataHint) {
    try {
      const parsed = JSON.parse(file.downloadMetadataHint);
      if (parsed.uploader) return parsed.uploader;
      if (parsed.channel) return parsed.channel;
      if (parsed.artist) return parsed.artist;
    } catch {
      // Ignore invalid JSON format hints (like "opus · ~137 kb/s")
    }
  }
  if (file.name.includes(" - ")) {
    return file.name.split(" - ")[0].trim();
  }
  return "";
};

export const getTrackTitle = (file: MediaFile | null) => {
  if (!file) return "";
  if (file.name.includes(" - ")) {
    return file.name.split(" - ").slice(1).join(" - ").trim();
  }
  return file.name;
};
