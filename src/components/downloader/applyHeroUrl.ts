import { useRuforgeStore } from "../../store/ruforgeStore";
import { youtubeUrlsMatch } from "../../youtubeUrl";

/**
 * Puts a link into the downloader bar the way a paste does: stale hero info and errors are
 * cleared and the loading flag is raised first, so the metadata effect starts fresh for the new URL.
 */
export function applyHeroUrl(url: string, hint: "clipboard" | "drop" | "explorer"): void {
  const st = useRuforgeStore.getState();
  if (!youtubeUrlsMatch(st.url.trim(), url)) {
    st.setVideoInfo(null);
    st.setMetadataError(null);
    st.setDownloaderMetadataLoading(true);
  }
  st.setDownloaderUrl(url);
  st.setDownloaderUrlSourceHint(hint);
}
