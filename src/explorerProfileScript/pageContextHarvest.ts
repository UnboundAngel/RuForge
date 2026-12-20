/** Tracklist harvest helpers inlined into the page-context probe IIFE. */
export function pageContextHarvestCode(): string {
  return `  function parseDurationText(text) {
    if (!text) return null;
    var trimmed = String(text).trim();
    if (!trimmed) return null;
    if (/^\\d+[\\d,]*\\s*(?:plays|views|listeners)/i.test(trimmed)) return null;
    var parts = trimmed.split(":").map(function(p) { return parseInt(p, 10); });
    if (parts.some(function(n) { return isNaN(n); })) return null;
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    if (parts.length === 1) return parts[0];
    return null;
  }
  function parseHeaderTrackCountFromRuns(runs) {
    if (!runs || !runs.length) return null;
    for (var i = 0; i < runs.length; i++) {
      var m = String(runs[i].text || "").match(/([\\d][\\d,]*)\\s+songs?/i);
      if (m) return parseInt(m[1].replace(/,/g, ""), 10);
    }
    return null;
  }
  function parseHeaderTrackCount(data) {
    try {
      var twoCol = data && data.contents && data.contents.twoColumnBrowseResultsRenderer;
      if (!twoCol) return null;
      var tabContents = twoCol.tabs && twoCol.tabs[0] && twoCol.tabs[0].tabRenderer
        && twoCol.tabs[0].tabRenderer.content && twoCol.tabs[0].tabRenderer.content.sectionListRenderer
        && twoCol.tabs[0].tabRenderer.content.sectionListRenderer.contents;
      if (tabContents && tabContents[0] && tabContents[0].musicResponsiveHeaderRenderer) {
        var runs = tabContents[0].musicResponsiveHeaderRenderer.secondSubtitle
          && tabContents[0].musicResponsiveHeaderRenderer.secondSubtitle.runs;
        var fromTab = parseHeaderTrackCountFromRuns(runs);
        if (fromTab != null) return fromTab;
      }
      var secContents = twoCol.secondaryContents && twoCol.secondaryContents.sectionListRenderer
        && twoCol.secondaryContents.sectionListRenderer.contents;
      if (secContents) {
        for (var hi = 0; hi < secContents.length; hi++) {
          var block = secContents[hi];
          if (block.musicResponsiveHeaderRenderer) {
            var hr = block.musicResponsiveHeaderRenderer.secondSubtitle
              && block.musicResponsiveHeaderRenderer.secondSubtitle.runs;
            var fromSec = parseHeaderTrackCountFromRuns(hr);
            if (fromSec != null) return fromSec;
          }
          if (block.musicPlaylistHeaderRenderer) {
            var pr = block.musicPlaylistHeaderRenderer.secondSubtitle
              && block.musicPlaylistHeaderRenderer.secondSubtitle.runs;
            var fromPl = parseHeaderTrackCountFromRuns(pr);
            if (fromPl != null) return fromPl;
          }
        }
      }
    } catch (e) {}
    return null;
  }
  function findTrackShelf(data) {
    if (!data || !data.contents) return null;
    var twoCol = data.contents.twoColumnBrowseResultsRenderer;
    if (!twoCol) return null;
    var secList = twoCol.secondaryContents && twoCol.secondaryContents.sectionListRenderer;
    if (secList && secList.contents) {
      for (var si = 0; si < secList.contents.length; si++) {
        var secBlock = secList.contents[si];
        if (secBlock.musicShelfRenderer) {
          return { kind: "musicShelfRenderer", shelf: secBlock.musicShelfRenderer };
        }
        if (secBlock.musicPlaylistShelfRenderer) {
          return { kind: "musicPlaylistShelfRenderer", shelf: secBlock.musicPlaylistShelfRenderer };
        }
      }
    }
    var tabs = twoCol.tabs;
    if (tabs && tabs[0] && tabs[0].tabRenderer && tabs[0].tabRenderer.content) {
      var tabList = tabs[0].tabRenderer.content.sectionListRenderer;
      if (tabList && tabList.contents) {
        for (var ti = 0; ti < tabList.contents.length; ti++) {
          var tabBlock = tabList.contents[ti];
          if (tabBlock.musicShelfRenderer) {
            return { kind: "musicShelfRenderer", shelf: tabBlock.musicShelfRenderer };
          }
          if (tabBlock.musicPlaylistShelfRenderer) {
            return { kind: "musicPlaylistShelfRenderer", shelf: tabBlock.musicPlaylistShelfRenderer };
          }
        }
      }
    }
    return null;
  }
  function parseTrackRow(entry, isAlbum) {
    if (!entry || entry.continuationItemRenderer) return null;
    var row = entry.musicResponsiveListItemRenderer;
    if (!row || !row.flexColumns || !row.flexColumns.length) return null;
    var flex0 = row.flexColumns[0] && row.flexColumns[0].musicResponsiveListItemFlexColumnRenderer;
    var runs0 = flex0 && flex0.text && flex0.text.runs && flex0.text.runs[0];
    if (!runs0) return null;
    var videoId = runs0.navigationEndpoint && runs0.navigationEndpoint.watchEndpoint
      && runs0.navigationEndpoint.watchEndpoint.videoId;
    var title = runs0.text;
    if (!videoId || !title) return null;
    var artist = null;
    if (row.flexColumns[1]) {
      var flex1 = row.flexColumns[1].musicResponsiveListItemFlexColumnRenderer;
      if (flex1 && flex1.text && flex1.text.runs && flex1.text.runs[0]) {
        artist = flex1.text.runs[0].text || null;
      }
    }
    var durationSeconds = null;
    if (row.fixedColumns && row.fixedColumns[0]) {
      var fixed0 = row.fixedColumns[0].musicResponsiveListItemFixedColumnRenderer;
      if (fixed0 && fixed0.text && fixed0.text.simpleText) {
        durationSeconds = parseDurationText(fixed0.text.simpleText);
      }
    }
    if (durationSeconds == null && isAlbum && row.flexColumns.length > 2) {
      for (var fi = 2; fi < row.flexColumns.length; fi++) {
        var flexN = row.flexColumns[fi].musicResponsiveListItemFlexColumnRenderer;
        var runN = flexN && flexN.text && flexN.text.runs && flexN.text.runs[0];
        if (runN && runN.text) {
          var parsed = parseDurationText(runN.text);
          if (parsed != null) {
            durationSeconds = parsed;
            break;
          }
        }
      }
    }
    var thumbnail = null;
    try {
      var thumbs = row.thumbnail && row.thumbnail.musicThumbnailRenderer
        && row.thumbnail.musicThumbnailRenderer.thumbnail
        && row.thumbnail.musicThumbnailRenderer.thumbnail.thumbnails;
      if (thumbs && thumbs.length) thumbnail = thumbs[thumbs.length - 1].url || null;
    } catch (e2) {}
    return {
      videoId: videoId,
      title: String(title).trim(),
      durationSeconds: durationSeconds,
      artist: artist,
      thumbnail: thumbnail
    };
  }
  function readHarvestedTracklist(playlistUrl, browseTargetUrl) {
    try {
      var browseEl = document.querySelector("ytmusic-browse-response");
      var data = browseEl && browseEl.data;
      if (!data || !data.contents) return null;
      var found = findTrackShelf(data);
      if (!found || !found.shelf || !found.shelf.contents) return null;
      var contents = found.shelf.contents;
      var hasContinuation = false;
      if (contents.length && contents[contents.length - 1].continuationItemRenderer) {
        hasContinuation = true;
      }
      var isAlbum = found.kind === "musicShelfRenderer";
      var tracks = [];
      var seen = {};
      for (var ri = 0; ri < contents.length; ri++) {
        if (contents[ri].continuationItemRenderer) continue;
        var parsed = parseTrackRow(contents[ri], isAlbum);
        if (!parsed || seen[parsed.videoId]) continue;
        seen[parsed.videoId] = true;
        tracks.push(parsed);
      }
      if (!tracks.length) return null;
      return {
        harvestSourceUrl: window.location.href.split("#")[0],
        playlistUrl: playlistUrl || null,
        browseTargetUrl: browseTargetUrl || null,
        shelfKind: found.kind,
        headerTrackCount: parseHeaderTrackCount(data),
        hasContinuation: hasContinuation,
        tracks: tracks
      };
    } catch (e) {}
    return null;
  }`;
}
