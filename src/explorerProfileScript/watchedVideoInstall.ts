import { tauriEmitHelperCode } from "./tauriEmitHelper";

export const EXPLORER_WATCHED_EVENT = "explorer-watched";

/** Emits once a watch page has actually played one video for 15 seconds. Ads and live streams do not count. */
export const EXPLORER_WATCHED_VIDEO_INSTALL = `(function(){
  ${tauriEmitHelperCode()}
  if (!__rf_tauri_emit || window.__rf_watch_ready || location.hostname !== "www.youtube.com") return;
  window.__rf_watch_ready = true;
  var id = null, seconds = 0;
  setInterval(function(){
    try {
      var p = document.getElementById("movie_player");
      if (location.pathname !== "/watch" || !p || typeof p.getVideoData !== "function") return;
      if (p.classList.contains("ad-showing") || p.classList.contains("ad-interrupting")) return;
      var v = p.querySelector("video");
      if (!v || v.paused) return;
      var d = p.getVideoData();
      if (!d || !d.video_id || d.isLive) return;
      if (d.video_id !== id) { id = d.video_id; seconds = 0; }
      seconds += 1;
      if (seconds === 15) __rf_tauri_emit("${EXPLORER_WATCHED_EVENT}", { videoId: id, title: d.title || null });
    } catch (e) {}
  }, 1000);
})();`;
