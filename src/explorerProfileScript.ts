import {
  avatarUrlProbeHelper,
  deepQueryHelper,
  profileNameProbeHelper,
} from "./explorerProfileScript/probeHelpers";
import { tauriEmitHelperCode } from "./explorerProfileScript/tauriEmitHelper";

/** Probe embedded Explorer for signed-in YouTube account; emits `explorer-youtube-profile`. */
export const EXPLORER_YOUTUBE_PROFILE_EVENT = "explorer-youtube-profile";

/** Label for the embedded music.youtube.com child webview created by MusicShell. */
export const MUSIC_EXPLORE_WEBVIEW_LABEL = "music-explore-view";

/** Hidden off-screen webview for boot cookie/profile probe only (never the visible Explorer surface). */
export const EXPLORER_SESSION_PROBE_WEBVIEW_LABEL = "explorer-session-probe";

export type ExplorerYouTubeProfilePayload = {
  displayName: string;
  avatarUrl?: string | null;
  channelHandle?: string | null;
} | null;

const PROFILE_EVENT = JSON.stringify(EXPLORER_YOUTUBE_PROFILE_EVENT);

function musicProfileProbeInner(): string {
  return `
    ${avatarUrlProbeHelper()}
    ${deepQueryHelper()}
    ${profileNameProbeHelper()}
    try {
      if (!__rf_tauri_emit) return;
      var avatarImg = null;
      var avatarBtn = null;
      try {
        avatarBtn = rfDeepQuery(
          "#avatar-btn, ytmusic-nav-bar #avatar-btn, ytmusic-app #avatar-btn"
        );
        avatarImg = rfDeepQuery(
          "#avatar-btn img, ytmusic-nav-bar #avatar-btn img, .yt-spec-avatar-shape img, #avatar img"
        );
        if (!avatarImg && avatarBtn) {
          avatarImg = avatarBtn.querySelector("img");
          if (!avatarImg && avatarBtn.shadowRoot) {
            avatarImg = avatarBtn.shadowRoot.querySelector("img");
          }
        }
      } catch (e) {}
      var avatarUrl = rfImgAvatarUrl(avatarImg);
      if (avatarUrl) {
        var name = rfMusicProfileName(avatarBtn);
        var channelHandle = null;
        if (!channelHandle) {
          try {
            var navLink = rfDeepQuery('ytmusic-nav-bar a[href*="/@"]')
              || rfDeepQuery('ytmusic-setting-channel a[href*="/@"]');
            if (navLink) {
              channelHandle = rfHandleFromHref(navLink.getAttribute("href") || "");
            }
          } catch (eLink) {}
        }
        if (!channelHandle || !name) {
          var domPick = rfExplorerProfileFromDom();
          name = domPick.name || name;
          if (!channelHandle && domPick.channelHandle) {
            channelHandle = domPick.channelHandle;
          }
        }
        if (!channelHandle) {
          var data = window.ytInitialData;
          var tb = data && data.response && data.response.topbar && data.response.topbar.desktopTopbarRenderer;
          if (tb) {
            var tbPick = rfHandleFromTopbarJson(tb);
            channelHandle = tbPick.channelHandle || channelHandle;
            if (!name) {
              var menuPick = rfScanAccountMenu(tb);
              name = menuPick.name || name;
            }
          }
        }
        if (channelHandle && channelHandle.indexOf("@") === 0) {
          name = name || channelHandle.slice(1);
        }
        var haveIdentity = rfHasIdentity(name, channelHandle);
        if (avatarUrl && !haveIdentity && __rf_attempt < __rf_max) {
          return;
        }
        if (!haveIdentity && __rf_attempt < __rf_max && !avatarUrl) {
          return;
        }
        emit({
          displayName: name || "Your channel",
          avatarUrl: avatarUrl,
          channelHandle: channelHandle
        });
        return;
      }
      var signIn = null;
      try {
        signIn = document.querySelector(
          "ytmusic-sign-in-button, ytmusic-app ytmusic-sign-in-button, a[href*='accounts.google.com']"
        );
      } catch (e) {}
      if (signIn) {
        emit(null);
        return;
      }
      var loggedIn = false;
      var loggedOut = false;
      try {
        var cfg = window.ytcfg && window.ytcfg.get && window.ytcfg.get("LOGGED_IN");
        if (cfg === true) loggedIn = true;
        if (cfg === false) loggedOut = true;
      } catch (e) {}
      if (loggedIn) {
        if (__rf_attempt >= __rf_max) {
          emit({ displayName: "Your channel", avatarUrl: null });
        }
        return;
      }
      if (loggedOut && signIn) {
        emit(null);
      }
    } catch (e) {}
  `;
}

function profileProbePollWrapper(body: string, maxAttempts: number): string {
  return `(function(){
  ${tauriEmitHelperCode()}
  var __rf_attempt = 0;
  var __rf_max = ${maxAttempts};
  window.__rf_profile_emitted = false;
  window.__rf_last_emit_key = "";
  var emit = function(payload) {
    var key = payload
      ? JSON.stringify({
          h: payload.channelHandle || null,
          a: payload.avatarUrl || null,
          n: payload.displayName || null
        })
      : "null";
    if (key === window.__rf_last_emit_key) return;
    window.__rf_last_emit_key = key;
    if (__rf_tauri_emit) __rf_tauri_emit(${PROFILE_EVENT}, payload);
    if (!payload) {
      window.__rf_profile_emitted = true;
      return;
    }
    var hasHandle = !!(payload.channelHandle);
    var hasAvatar = !!(payload.avatarUrl);
    if (hasHandle) {
      window.__rf_profile_emitted = true;
      return;
    }
    if (hasAvatar && __rf_attempt >= __rf_max) {
      window.__rf_profile_emitted = true;
    }
  };
  function __rf_tick() {
    __rf_attempt++;
    ${body}
    if (window.__rf_profile_emitted || __rf_attempt >= __rf_max) return;
    setTimeout(__rf_tick, 650);
  }
  __rf_tick();
})();`;
}

function explorerProfileProbeInner(): string {
  return `
    ${avatarUrlProbeHelper()}
    ${deepQueryHelper()}
    ${profileNameProbeHelper()}
      try {
        if (!__rf_tauri_emit) return;
        var rfHost = String(window.location.hostname || "").toLowerCase(); if (rfHost !== "youtube.com" && rfHost.slice(-12) !== ".youtube.com") return;
        var loggedInCfg = false;
        var loggedOut = false;
        try {
          var cfg = window.ytcfg && window.ytcfg.get && window.ytcfg.get("LOGGED_IN");
          if (cfg === true) loggedInCfg = true;
          if (cfg === false) loggedOut = true;
        } catch (e) {}
        var name = null;
        var channelHandle = null;
        var avatarUrl = null;
        try {
          var avatarBtnDom = rfDeepQuery(
            "button#avatar-btn, ytd-topbar-menu-button-renderer #avatar-btn, ytd-topbar-menu-button-renderer button"
          );
          var domImgEarly = rfDeepQuery(
            "button#avatar-btn img, ytd-topbar-menu-button-renderer img, .yt-spec-avatar-shape img"
          );
          if (!domImgEarly && avatarBtnDom) {
            domImgEarly = avatarBtnDom.querySelector("img");
            if (!domImgEarly && avatarBtnDom.shadowRoot) {
              domImgEarly = avatarBtnDom.shadowRoot.querySelector("img");
            }
          }
          avatarUrl = rfImgAvatarUrl(domImgEarly) || avatarUrl;
        } catch (eDomEarly) {}
        var data = window.ytInitialData;
        var tb = data && data.response && data.response.topbar && data.response.topbar.desktopTopbarRenderer;
        if (tb) {
          var avatarBtn = tb.avatarButton && tb.avatarButton.avatarButtonRenderer;
          if (avatarBtn && avatarBtn.image && avatarBtn.image.thumbnails) {
            avatarUrl = rfThumbUrl(avatarBtn.image.thumbnails) || avatarUrl;
          }
          var entry = tb.interactiveAccountEntryPointRenderer;
          if (entry && entry.buttonRenderer && entry.buttonRenderer.avatar && entry.buttonRenderer.avatar.avatarRenderer) {
            var avR = entry.buttonRenderer.avatar.avatarRenderer;
            if (avR.image && avR.image.thumbnails) {
              avatarUrl = rfThumbUrl(avR.image.thumbnails) || avatarUrl;
            }
          }
          var menuPick = rfScanAccountMenu(tb);
          name = menuPick.name || name;
          channelHandle = menuPick.channelHandle || channelHandle;
          avatarUrl = menuPick.avatarUrl || avatarUrl;
          if (!channelHandle) {
            var tbPick = rfHandleFromTopbarJson(tb);
            channelHandle = tbPick.channelHandle || channelHandle;
          }
        }
        if (!channelHandle || !name) {
          var domPick = rfExplorerProfileFromDom();
          name = domPick.name || name;
          if (!channelHandle && domPick.channelHandle) {
            channelHandle = domPick.channelHandle;
          }
        }
        if (!name && channelHandle && channelHandle.indexOf("@") === 0) {
          name = channelHandle.slice(1);
        }
        var domHasAvatarBtn = false;
        try {
          domHasAvatarBtn = !!rfDeepQuery(
            "#avatar-btn, ytd-topbar-menu-button-renderer #avatar-btn, button[aria-label*='Account menu']"
          );
        } catch (eBtn) {}
        var hasTopbarAvatar = !!(tb && tb.avatarButton);
        var signedIn = loggedInCfg || !!avatarUrl || hasTopbarAvatar || domHasAvatarBtn;
        if (loggedOut && tb && tb.signInButton && !tb.avatarButton && !avatarUrl && !domHasAvatarBtn) {
          emit(null);
          return;
        }
        if (!signedIn) { if (__rf_attempt < __rf_max) return; emit(null); return; }
        if (!channelHandle && __rf_attempt >= 4 && __rf_attempt <= 6 && !window.__rf_menu_opened) {
          try {
            var menuBtn = rfDeepQuery(
              "button#avatar-btn, ytd-topbar-menu-button-renderer #avatar-btn, ytd-topbar-menu-button-renderer button"
            );
            if (menuBtn) {
              window.__rf_menu_opened = true;
              menuBtn.click();
            }
          } catch (eMenu) {}
        }
        if (avatarUrl) {
          emit({
            displayName: name || "Your channel",
            avatarUrl: avatarUrl,
            channelHandle: channelHandle
          });
          if (channelHandle) return;
        }
        var haveIdentity = rfHasIdentity(name, channelHandle);
        if (haveIdentity || __rf_attempt >= __rf_max) {
          emit({
            displayName: name || "Your channel",
            avatarUrl: avatarUrl,
            channelHandle: channelHandle
          });
        }
      } catch (e) {}
  `;
}

export function buildExplorerProfileProbeScript(maxAttempts: number): string {
  return profileProbePollWrapper(explorerProfileProbeInner(), maxAttempts);
}

export const EXPLORER_PROFILE_PROBE_SCRIPT = buildExplorerProfileProbeScript(16);

export const MUSIC_EXPLORE_PROFILE_PROBE_SCRIPT = profileProbePollWrapper(
  musicProfileProbeInner(),
  12,
);

/** Emitted by the injected script when the active YTM track changes. */
export const MUSIC_EXPLORE_NOW_PLAYING_EVENT = "music-explore-now-playing";

/** Emitted on navigation with page kind, title, and playlist URL hints for the bottom bar. */
export const MUSIC_EXPLORE_PAGE_CONTEXT_EVENT = "music-explore-page-context";

/** Now-playing probe ΓÇö safe to re-inject whenever the explore webview is shown. */
export const MUSIC_EXPLORE_NOW_PLAYING_INSTALL = `(function(){
  ${tauriEmitHelperCode()}
  if (!__rf_tauri_emit) return;
  window.__rf_last_vid = window.__rf_last_vid || null;
  function readNowPlaying() {
    var videoId = null, title = null, artist = null;
    try {
      var player = document.getElementById("movie_player");
      if (player) {
        var adShowing = player.classList.contains("ad-showing")
          || player.classList.contains("ad-interrupting")
          || !!document.querySelector(".ytp-ad-player-overlay-interrupt, .ytp-ad-preview-container");
        if (adShowing) {
          window.__rf_last_vid = null;
          return { videoId: null, title: null, artist: null };
        }
        if (typeof player.getVideoData === "function") {
          var data = player.getVideoData();
          if (data && data.video_id) {
            videoId = data.video_id;
            title = data.title || null;
            artist = data.author || null;
          }
        }
      }
    } catch (e) {}
    if (!videoId) {
      try {
        var links = document.querySelectorAll('ytmusic-player-bar a[href*="watch"], ytmusic-player-bar a[href*="v="]');
        for (var i = 0; i < links.length; i++) {
          var lm = (links[i].href || "").match(/[?&]v=([A-Za-z0-9_-]{11})/);
          if (lm) { videoId = lm[1]; break; }
        }
      } catch (e) {}
    }
    if (!videoId) {
      try {
        var page = document.querySelector("ytmusic-player-page");
        var resp = page && (page.playerResponse || page.data);
        if (resp && resp.videoDetails && resp.videoDetails.videoId) {
          videoId = resp.videoDetails.videoId;
          title = resp.videoDetails.title || null;
          artist = resp.videoDetails.author || null;
        }
      } catch (e) {}
    }
    if (videoId && !title) {
      try {
        var titleEl = document.querySelector("ytmusic-player-bar .title, ytmusic-player-bar .byline");
        if (titleEl) title = (titleEl.textContent || "").trim() || null;
      } catch (e) {}
    }
    if (!videoId) {
      var um = window.location.href.match(/[?&]v=([A-Za-z0-9_-]{11})/);
      if (um) videoId = um[1];
    }
    return { videoId: videoId, title: title, artist: artist };
  }
  function emitNowPlayingWith(np) {
    try {
      if (!np.videoId) return;
      if (window.__rf_last_vid === np.videoId) return;
      window.__rf_last_vid = np.videoId;
      __rf_tauri_emit("music-explore-now-playing", np);
    } catch (e) {}
  }
  function emitNowPlaying() {
    try { emitNowPlayingWith(readNowPlaying()); } catch (e) {}
  }
  function tryEmitNowPlaying(retries) {
    var np = readNowPlaying();
    if (!np.videoId && retries > 0) {
      setTimeout(function(){ tryEmitNowPlaying(retries - 1); }, 800);
      return;
    }
    if (np.videoId) emitNowPlayingWith(np);
  }
  window.__rf_emitNowPlaying = emitNowPlaying;
  if (!window.__rf_np_ready) {
    window.__rf_np_ready = true;
    window.addEventListener("yt-navigate-finish", function(){
      window.__rf_last_vid = null;
      window.__rf_emitNowPlaying();
    });
    window.addEventListener("yt-player-updated", function(){
      setTimeout(function(){ window.__rf_emitNowPlaying(); }, 100);
    });
    document.addEventListener("play", function(){
      setTimeout(function(){ tryEmitNowPlaying(2); }, 400);
    }, true);
  }
  window.__rf_emitNowPlaying();
})();`;

/** Injected into music-explore-view: URL bridge + profile re-probe on navigation. */
export const MUSIC_EXPLORE_INIT_SCRIPT = `(function(){
  ${tauriEmitHelperCode()}
  function emitUrl() {
    if (__rf_tauri_emit) {
      __rf_tauri_emit("music-explore-url", window.location.href);
    }
  }
  function probeProfile() {${musicProfileProbeInner()}}
  function tick(onNavigateFinish) {
    emitUrl();
    probeProfile();
    if (window.__rf_emitNowPlaying) window.__rf_emitNowPlaying();
    if (onNavigateFinish && window.__rf_refreshBrowseContext) {
      window.__rf_refreshBrowseContext();
    } else if (window.__rf_emitPageContext) {
      window.__rf_emitPageContext();
    }
  }
  if (!window.__rf_mu_ready) {
    window.__rf_mu_ready = true;
    window.addEventListener("yt-navigate-finish", function() { tick(true); });
  }
  tick(false);
})();`;
