import { normalizeDownloadAudioFormat, ytdlpAudioOnlyFormat } from "./downloadFormat";
import type { DownloadJobOptions } from "./downloadQueue";

export function normalizePersistedOptions(opts: DownloadJobOptions): DownloadJobOptions {
  let options: DownloadJobOptions = {
    ...opts,
    audioOnly: opts?.audioOnly === true,
    audioFormat: normalizeDownloadAudioFormat(opts?.audioFormat),
    autoScrubberPreviews: opts?.autoScrubberPreviews !== false,
    downloadComments: opts?.downloadComments === true,
  };
  if (options.audioOnly) {
    options = {
      ...options,
      format: ytdlpAudioOnlyFormat(),
      subLangs: "",
    };
  }
  return options;
}
