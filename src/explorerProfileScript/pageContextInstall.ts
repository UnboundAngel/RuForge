import { pageContextHarvestCode } from "./pageContextHarvest";
import { tauriEmitHelperCode } from "./tauriEmitHelper";

/** Page-context probe; inject on webview create / reload (History hooks persist for SPA nav). */
export const MUSIC_EXPLORE_PAGE_CONTEXT_INSTALL = `(function(){
  ${tauriEmitHelperCode()}
  if (!__rf_tauri_emit) return;
${pageContextHarvestCode()}
  function rfReadH1HeaderTitle(headerRoot) {
    if (!headerRoot) return null;
    try {
      var h1Title = headerRoot.querySelector("h1 .title, h1 yt-formatted-string.title");
      if (h1Title) {
        var t = (h1Title.textContent || "").trim();
        if (t) return t;
      }
    } catch (e) {}
    return null;
  }
  function readPageContext() {
    var href = window.location.href;
    var path = (window.location.pathname || "/").replace(/\\/+$/, "") || "/";
    var kind = "other";
    var pageTitle = null;
    var playlistUrl = null;
    var isPlaylistPage = false;
    var browseTargetUrl = null;
    var shelfLinks = [];

    if (path === "" || path === "/") kind = "home";
    else if (path.indexOf("/search") === 0) kind = "search";
    else if (path.indexOf("/library") === 0) kind = "library";
    else if (path.indexOf("/watch") === 0) {
      var listParam = new URLSearchParams(window.location.search).get("list");
      if (listParam) {
        kind = "playlist";
        playlistUrl = "https://music.youtube.com/playlist?list=" + listParam;
        isPlaylistPage = true;
      } else kind = "watch";
    }
    else if (path.indexOf("/playlist") === 0) {
      kind = "playlist";
      isPlaylistPage = true;
      if (/[?&]list=/.test(window.location.search)) playlistUrl = href.split("#")[0];
    }
    else if (path.indexOf("/channel") === 0) kind = "channel";
    else if (path.indexOf("/@") === 0) kind = "artist";
    else if (path.indexOf("/browse") === 0) kind = "browse";

    try {
      var header = document.querySelector("ytmusic-detail-header-renderer");
      if (header) {
        var titleEl = header.querySelector(".title, h2, yt-formatted-string.title");
        if (titleEl) pageTitle = (titleEl.textContent || "").trim() || null;
        var subEl = header.querySelector(".subtitle, .second-subtitle");
        var sub = subEl ? (subEl.textContent || "").toLowerCase() : "";
        if (sub.indexOf("playlist") >= 0) {
          kind = "playlist";
          isPlaylistPage = true;
        } else if (sub.indexOf("album") >= 0 && kind === "browse") kind = "album";
        else if (sub.indexOf("artist") >= 0 && kind === "browse") kind = "artist";
      }
    } catch (e) {}

    try {
      if (kind === "album" || (kind === "browse" && pageTitle)) {
        var plAnchors = document.querySelectorAll(
          'a[href*="/playlist?list=OLAK"], a[href*="/playlist?list=VL"], ytmusic-detail-header-renderer a[href*="list="]'
        );
        for (var pi = 0; pi < plAnchors.length; pi++) {
          var ph = plAnchors[pi].href || "";
          var pm = ph.match(/[?&]list=([^&]+)/);
          if (pm && pm[1] && (pm[1].indexOf("OLAK") === 0 || pm[1].indexOf("VL") === 0 || pm[1].indexOf("PL") === 0)) {
            playlistUrl = "https://music.youtube.com/playlist?list=" + pm[1];
            isPlaylistPage = true;
            kind = "album";
            break;
          }
        }
      }
    } catch (e) {}

    try {
      if (document.querySelector('[page-type="MUSIC_PAGE_TYPE_PLAYLIST"], ytmusic-playlist-header-renderer')) {
        kind = "playlist";
        isPlaylistPage = true;
      }
      if (!pageTitle) {
        var playlistHeader = document.querySelector("ytmusic-playlist-header-renderer");
        if (playlistHeader) {
          kind = "playlist";
          isPlaylistPage = true;
          var plTitleEl = playlistHeader.querySelector(".title, h2, yt-formatted-string.title");
          if (plTitleEl) {
            var plTitle = (plTitleEl.textContent || "").trim();
            if (plTitle) pageTitle = plTitle;
          }
        }
      }
    } catch (e) {}

    try {
      if (!pageTitle) {
        var responsiveHeader = document.querySelector("ytmusic-responsive-header-renderer");
        if (responsiveHeader) {
          var rhTitle = rfReadH1HeaderTitle(responsiveHeader);
          if (rhTitle) pageTitle = rhTitle;
          if (document.querySelector('[page-type="MUSIC_PAGE_TYPE_PLAYLIST"]')) {
            kind = "playlist";
            isPlaylistPage = true;
          }
        }
      }
    } catch (e) {}

    try {
      if (!pageTitle && (kind === "artist" || kind === "channel")) {
        var immersiveHeader = document.querySelector("ytmusic-immersive-header-renderer");
        if (immersiveHeader) {
          var imTitle = rfReadH1HeaderTitle(immersiveHeader);
          if (imTitle) pageTitle = imTitle;
        }
      }
    } catch (e) {}

    if (kind === "other") {
      try {
        var plLinks = document.querySelectorAll('a[href*="list="]');
        for (var i = 0; i < plLinks.length; i++) {
          var lh = plLinks[i].href || "";
          var lm = lh.match(/[?&]list=([^&]+)/);
          if (lm && lm[1] && lm[1].length > 10) {
            kind = "playlist";
            isPlaylistPage = true;
            playlistUrl = "https://music.youtube.com/playlist?list=" + lm[1];
            break;
          }
        }
      } catch (e) {}
    }

    try {
      var shelfAnchors = document.querySelectorAll(
        'ytmusic-carousel a[href*="/browse/"], ytmusic-carousel a[href*="/playlist?list="], ' +
        'ytmusic-shelf-renderer a[href*="/browse/"], ytmusic-shelf-renderer a[href*="/playlist?list="], ' +
        'ytmusic-browse a[href*="/browse/MP"], ytmusic-browse a[href*="/playlist?list="]'
      );
      var seenShelf = {};
      for (var si = 0; si < shelfAnchors.length; si++) {
        var sh = (shelfAnchors[si].href || "").split("#")[0];
        if (!sh || seenShelf[sh]) continue;
        if (sh.indexOf("/browse/MP") < 0 && sh.indexOf("list=OLAK") < 0 && sh.indexOf("list=PL") < 0 && sh.indexOf("list=VL") < 0) continue;
        seenShelf[sh] = true;
        var st = "";
        try {
          var card = shelfAnchors[si].closest("ytmusic-responsive-list-item-renderer, ytmusic-two-row-item-renderer");
          if (card) {
            var te = card.querySelector(".title, yt-formatted-string.title, .text");
            if (te) st = (te.textContent || "").trim();
          }
        } catch (e2) {}
        shelfLinks.push({ title: st || sh, url: sh });
        if (shelfLinks.length >= 50) break;
      }
    } catch (e) {}

    if (path.indexOf("/browse/MP") === 0) {
      browseTargetUrl = href.split("#")[0];
    } else if (kind === "artist" || kind === "channel") {
      if (path.indexOf("/browse/MP") === 0) browseTargetUrl = href.split("#")[0];
    } else if (kind === "album" || kind === "browse") {
      browseTargetUrl = href.split("#")[0];
    }

    var harvestedTracklist = readHarvestedTracklist(playlistUrl, browseTargetUrl);

    return {
      url: href,
      kind: kind,
      pageTitle: pageTitle,
      playlistUrl: playlistUrl,
      isPlaylistPage: isPlaylistPage,
      browseTargetUrl: browseTargetUrl,
      shelfLinks: shelfLinks,
      harvestedTracklist: harvestedTracklist
    };
  }
  function browseDataHasTrackShelf() {
    try {
      var browseEl = document.querySelector("ytmusic-browse-response");
      var data = browseEl && browseEl.data;
      if (!data || !data.contents) return false;
      var found = findTrackShelf(data);
      return !!(found && found.shelf && found.shelf.contents && found.shelf.contents.length);
    } catch (e) {}
    return false;
  }
  function pageKindNeedsHeaderTitle(kind) {
    return kind === "playlist" || kind === "album" || kind === "artist" || kind === "channel";
  }
  function pageKindNeedsTrackShelf(kind) {
    return kind === "playlist" || kind === "album";
  }
  function browseContextPollSatisfied() {
    try {
      var ctx = readPageContext();
      var titleOk = !pageKindNeedsHeaderTitle(ctx.kind) || !!ctx.pageTitle;
      var shelfOk = !pageKindNeedsTrackShelf(ctx.kind) || browseDataHasTrackShelf();
      return titleOk && shelfOk;
    } catch (e) {}
    return true;
  }
  function clearBrowseDataWatcher() {
    if (window.__rf_browse_poll) {
      clearInterval(window.__rf_browse_poll);
      window.__rf_browse_poll = null;
    }
  }
  function armBrowseDataWatcher() {
    clearBrowseDataWatcher();
    if (browseContextPollSatisfied()) {
      return;
    }
    var started = Date.now();
    var maxMs = 4000;
    var intervalMs = 100;
    window.__rf_browse_poll = setInterval(function() {
      window.__rf_emitPageContext();
      if (browseContextPollSatisfied() || Date.now() - started >= maxMs) {
        clearBrowseDataWatcher();
      }
    }, intervalMs);
  }
  function emitPageContext() {
    try {
      var ctx = readPageContext();
      var shelfKey = "";
      try { shelfKey = JSON.stringify(ctx.shelfLinks || []); } catch (e) { shelfKey = ""; }
      var harvestKey = "";
      try {
        harvestKey = ctx.harvestedTracklist
          ? ctx.harvestedTracklist.tracks.length + "|" + (ctx.harvestedTracklist.headerTrackCount || "")
            + "|" + (ctx.harvestedTracklist.hasContinuation ? "c" : "")
            + "|" + (ctx.harvestedTracklist.tracks[0] && ctx.harvestedTracklist.tracks[0].videoId || "")
          : "";
      } catch (e2) { harvestKey = ""; }
      var key = ctx.kind + "|" + ctx.url + "|" + (ctx.playlistUrl || "") + "|" + (ctx.pageTitle || "") + "|" + (ctx.browseTargetUrl || "") + "|" + shelfKey + "|" + harvestKey;
      if (window.__rf_last_ctx === key) return;
      window.__rf_last_ctx = key;
      __rf_tauri_emit("music-explore-page-context", ctx);
    } catch (e) {}
  }
  function emitUrlSync() {
    try {
      if (__rf_tauri_emit) __rf_tauri_emit("music-explore-url", window.location.href);
    } catch (e) {}
  }
  function refreshBrowseContext() {
    emitUrlSync();
    window.__rf_emitPageContext();
    armBrowseDataWatcher();
  }
  window.__rf_emitPageContext = emitPageContext;
  window.__rf_refreshBrowseContext = refreshBrowseContext;
  if (!window.__rf_ctx_ready) {
    window.__rf_ctx_ready = true;
    function onSpaNav() {
      refreshBrowseContext();
    }
    if (!window.__rf_history_nav_patched) {
      window.__rf_history_nav_patched = true;
      var origPushState = history.pushState.bind(history);
      var origReplaceState = history.replaceState.bind(history);
      history.pushState = function(state, title, url) {
        var ret = origPushState(state, title, url);
        onSpaNav();
        return ret;
      };
      history.replaceState = function(state, title, url) {
        var ret = origReplaceState(state, title, url);
        onSpaNav();
        return ret;
      };
    }
    window.addEventListener("popstate", onSpaNav);
    window.addEventListener("yt-navigate-finish", onSpaNav);
  }
  refreshBrowseContext();
})();`;
