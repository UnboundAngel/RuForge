(function () {
  try {
    var host = (window.location.hostname || "").toLowerCase();
    if (host !== "www.youtube.com" && host !== "music.youtube.com") return;
    if (window.top !== window || window.__rfExplorerMedia) return;
    window.__rfExplorerMedia = true;

    // Windows runs the flyout clock itself; only a real jump needs a resend.
    var DRIFT_S = 1.5;
    var session = navigator.mediaSession;
    var handlers = {};
    var active = false;
    var sentKey = null;
    var sentPosition = 0;
    var sentAt = 0;
    var sentPlaying = false;

    // YouTube drives next and previous through these; capturing them before the page registers
    // lets the flyout's buttons do what Chromium's own session did.
    if (session && typeof session.setActionHandler === "function") {
      var setHandler = session.setActionHandler.bind(session);
      session.setActionHandler = function (action, handler) {
        setHandler(action, handler);
        handlers[action] = typeof handler === "function" ? handler : null;
        schedule();
      };
    }

    function invoke(state) {
      var internals = window.__TAURI_INTERNALS__;
      if (!internals || typeof internals.invoke !== "function") return;
      var pending = internals.invoke("plugin:explorer-media|report", { state: state });
      if (pending && typeof pending.catch === "function") {
        pending.catch(function () {
          sentKey = null;
        });
      }
    }

    function mainVideo() {
      return (
        document.querySelector("#movie_player video.html5-main-video") ||
        document.querySelector("#movie_player video")
      );
    }

    function artwork(meta) {
      var best = null;
      var bestSize = -1;
      (meta && meta.artwork ? Array.prototype.slice.call(meta.artwork) : []).forEach(function (a) {
        var size = parseInt(String(a.sizes || "0").split("x")[0], 10) || 0;
        if (a.src && size > bestSize) {
          best = a.src;
          bestSize = size;
        }
      });
      return best;
    }

    function readState(video) {
      if (!video || !video.currentSrc) return null;
      var meta = session && session.metadata;
      var title = (meta && meta.title) || document.title.replace(/ - YouTube( Music)?$/, "");
      return {
        title: String(title || ""),
        artist: String((meta && meta.artist) || ""),
        artwork: artwork(meta),
        playing: !video.paused && !video.ended,
        muted: video.muted || video.volume === 0,
        position: video.currentTime || 0,
        duration: video.duration || 0,
        canPrev: !!handlers.previoustrack,
        canNext: !!handlers.nexttrack,
      };
    }

    function push(state) {
      if (!state) {
        if (sentKey === null) return;
        sentKey = null;
        invoke(null);
        return;
      }
      var key = JSON.stringify([state.title, state.artist, state.artwork, state.playing, state.muted, state.duration, state.canPrev, state.canNext]);
      var now = performance.now();
      var expected = sentPosition + (sentPlaying ? (now - sentAt) / 1000 : 0);
      if (key === sentKey && Math.abs(state.position - expected) < DRIFT_S) return;
      sentKey = key;
      sentPosition = state.position;
      sentAt = now;
      sentPlaying = state.playing;
      invoke(state);
    }

    var queued = false;
    function schedule() {
      if (queued || !active) return;
      queued = true;
      setTimeout(function () {
        queued = false;
        if (active) push(readState(mainVideo()));
      }, 0);
    }

    // Muted hover previews and a page that only loaded a video never take the session.
    function onMedia(e) {
      var video = mainVideo();
      if (!video || e.target !== video) return;
      // The next video empties the element first; only a player that stays empty leaves.
      if (e.type === "emptied") {
        setTimeout(function () {
          var v = mainVideo();
          if (v && v.currentSrc) return;
          active = false;
          push(null);
        }, 1500);
        return;
      }
      if ((e.type === "playing" || e.type === "volumechange") && !video.paused && !video.muted) active = true;
      schedule();
    }

    ["playing", "pause", "volumechange", "seeked", "ratechange", "durationchange", "loadedmetadata", "ended", "emptied", "timeupdate"].forEach(
      function (type) {
        document.addEventListener(type, onMedia, true);
      }
    );
    window.addEventListener("pagehide", function () {
      active = false;
      push(null);
    });

    function call(name, details, fallback) {
      var h = handlers[name];
      if (h) {
        details.action = name;
        h(details);
      } else if (fallback) {
        fallback();
      }
    }

    window.__rfExplorerMediaAction = function (action) {
      var video = mainVideo();
      if (!video || !action) return;
      switch (action.type) {
        case "play":
          return call("play", {}, function () {
            var p = video.play();
            if (p && typeof p.catch === "function") p.catch(function () {});
          });
        case "pause":
          return call("pause", {}, function () {
            video.pause();
          });
        case "stop":
          return video.pause();
        case "next":
          return call("nexttrack", {});
        case "prev":
          return call("previoustrack", {});
        case "seek":
          if (typeof action.seconds !== "number" || !isFinite(action.seconds)) return;
          return call("seekto", { seekTime: action.seconds }, function () {
            video.currentTime = action.seconds;
          });
      }
    };
  } catch (e) {}
})();
