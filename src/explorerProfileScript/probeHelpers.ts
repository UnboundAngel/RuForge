export function avatarUrlProbeHelper(): string {
  return `
    function rfSanitizeAvatarUrl(raw) {
      if (!raw || typeof raw !== "string") return null;
      var u = String(raw).trim();
      if (!u) return null;
      var lower = u.toLowerCase();
      if (lower.indexOf("blob:") === 0 || lower.indexOf("about:") === 0 || lower.indexOf("javascript:") === 0) return null;
      if (lower.indexOf("data:") === 0) return null;
      if (u.indexOf("//") === 0) u = "https:" + u;
      if (u.indexOf("http://") !== 0 && u.indexOf("https://") !== 0) return null;
      return u;
    }
    function rfThumbUrl(thumbs) {
      if (!thumbs || !thumbs.length) return null;
      var last = thumbs[thumbs.length - 1];
      return rfSanitizeAvatarUrl(last && last.url);
    }
    function rfImgAvatarUrl(img) {
      if (!img) return null;
      try {
        var srcset = img.getAttribute("srcset");
        if (srcset) {
          var parts = srcset.split(",");
          var pick = parts[parts.length - 1].trim().split(/\\s+/)[0];
          var fromSet = rfSanitizeAvatarUrl(pick);
          if (fromSet) return fromSet;
        }
      } catch (e) {}
      try {
        return rfSanitizeAvatarUrl(img.currentSrc || img.src || img.getAttribute("src"));
      } catch (e2) {}
      return null;
    }
  `;
}

export function profileNameProbeHelper(): string {
  return `
    function rfIsGenericProfileName(n) {
      if (!n || typeof n !== "string") return true;
      var lower = String(n).trim().toLowerCase();
      if (!lower) return true;
      if (lower === "your channel" || lower === "youtube" || lower === "account") return true;
      if (lower.indexOf("avatar") >= 0 || lower.indexOf("profile picture") >= 0) return true;
      if (lower.indexOf("channel avatar") >= 0) return true;
      return false;
    }
    function rfNormalizeProfileName(raw) {
      if (!raw || typeof raw !== "string") return null;
      var n = String(raw).trim();
      if (rfIsGenericProfileName(n)) return null;
      var colon = n.indexOf(":");
      if (colon > 0 && colon < n.length - 1) {
        var tail = n.slice(colon + 1).trim();
        if (tail && !rfIsGenericProfileName(tail)) return tail;
      }
      return n;
    }
    function rfNormalizeHandle(raw) {
      if (!raw || typeof raw !== "string") return null;
      var t = String(raw).trim().replace(/^\\/+/, "");
      var at = t.indexOf("@");
      if (at >= 0) t = t.slice(at);
      return rfHandleFromText(t);
    }
    function rfHandleFromHref(href) {
      if (!href || typeof href !== "string") return null;
      var m = href.match(/@([A-Za-z0-9._-]{1,30})/);
      if (m) return "@" + m[1];
      return null;
    }
    function rfWalkForAccountName(obj, depth, seen) {
      if (!obj || depth > 12) return null;
      if (typeof obj !== "object") return null;
      try {
        if (!seen) seen = new Set();
        if (seen.has(obj)) return null;
        seen.add(obj);
      } catch (e) {}
      if (obj.accountName && obj.accountName.simpleText) {
        var a = rfNormalizeProfileName(obj.accountName.simpleText);
        if (a) return a;
      }
      if (obj.channelName && obj.channelName.simpleText) {
        var c = rfNormalizeProfileName(obj.channelName.simpleText);
        if (c) return c;
      }
      var keys = Object.keys(obj);
      for (var i = 0; i < keys.length; i++) {
        var v = obj[keys[i]];
        if (v && typeof v === "object") {
          var found = rfWalkForAccountName(v, depth + 1, seen);
          if (found) return found;
        }
      }
      return null;
    }
    function rfMusicProfileName(avatarBtn) {
      var fromAria = null;
      try {
        if (avatarBtn) {
          fromAria = rfNormalizeProfileName(avatarBtn.getAttribute("aria-label"))
            || rfNormalizeProfileName(avatarBtn.getAttribute("title"));
        }
      } catch (e) {}
      if (fromAria) return fromAria;
      try {
        var walked = rfWalkForAccountName(window.ytInitialData, 0, null);
        if (walked) return walked;
      } catch (e2) {}
      try {
        var link = rfDeepQuery(
          'ytmusic-nav-bar a[href*="/@"], ytmusic-nav-bar a[href*="/channel/"], a[href*="music.youtube.com/@"], ytmusic-setting-channel a'
        );
        if (link) {
          var h = rfHandleFromHref(link.getAttribute("href") || "");
          if (h) return h;
          var lt = rfNormalizeProfileName(link.textContent);
          if (lt) return lt;
        }
      } catch (e3) {}
      return null;
    }
    function rfExplorerAccountHandle(item) {
      if (!item) return null;
      try {
        var ep = item.serviceEndpoint || item.navigationEndpoint;
        var be = ep && ep.browseEndpoint;
        if (be && be.canonicalBaseUrl) {
          return rfHandleFromHref(be.canonicalBaseUrl);
        }
      } catch (e) {}
      return null;
    }
    function rfHandleFromText(raw) {
      if (!raw || typeof raw !== "string") return null;
      var t = String(raw).trim();
      if (t.indexOf("@") !== 0 || t.length < 3) return null;
      if (!/^@[A-Za-z0-9._-]{1,30}$/.test(t)) return null;
      return t;
    }
    function rfSlugHandle(raw) {
      if (!raw || typeof raw !== "string") return null;
      var t = String(raw).trim();
      if (/^[A-Za-z0-9._-]{3,30}$/.test(t)) return "@" + t;
      return null;
    }
    function rfTextFromFormatted(obj) {
      if (!obj || typeof obj !== "object") return null;
      if (obj.simpleText && typeof obj.simpleText === "string") {
        var st = String(obj.simpleText).trim();
        if (st) return st;
      }
      if (obj.runs && obj.runs.length) {
        var parts = [];
        for (var ri = 0; ri < obj.runs.length; ri++) {
          if (obj.runs[ri] && obj.runs[ri].text) {
            parts.push(String(obj.runs[ri].text));
          }
        }
        var joined = parts.join("").trim();
        if (joined) return joined;
      }
      return null;
    }
    function rfExtractAccountItem(item) {
      if (!item) return { name: null, channelHandle: null, avatarUrl: null };
      var name = null;
      var channelHandle = null;
      var avatarUrl = null;
      try {
        var nameText = rfTextFromFormatted(item.accountName);
        if (nameText) {
          name = rfNormalizeProfileName(nameText) || name;
        }
        var bylineText = rfTextFromFormatted(item.accountByline);
        if (bylineText) {
          channelHandle = rfNormalizeHandle(bylineText) || rfHandleFromText(bylineText) || rfSlugHandle(bylineText) || channelHandle;
        }
        var handleText = rfTextFromFormatted(item.channelHandle);
        if (handleText) {
          channelHandle = rfNormalizeHandle(handleText) || rfHandleFromText(handleText) || rfSlugHandle(handleText) || channelHandle;
        }
        channelHandle = rfExplorerAccountHandle(item) || channelHandle;
        if (item.accountPhoto && item.accountPhoto.thumbnails) {
          avatarUrl = rfThumbUrl(item.accountPhoto.thumbnails) || avatarUrl;
        }
      } catch (e) {}
      return { name: name, channelHandle: channelHandle, avatarUrl: avatarUrl };
    }
    function rfScanAccountMenu(tb) {
      var name = null;
      var channelHandle = null;
      var avatarUrl = null;
      try {
        var menu = tb && tb.accountMenu && tb.accountMenu.accountMenuRenderer;
        if (!menu) return { name: name, channelHandle: channelHandle, avatarUrl: avatarUrl };
        var header = menu.header && menu.header.accountSectionListRenderer;
        if (header && header.contents) {
          for (var hi = 0; hi < header.contents.length; hi++) {
            var section = header.contents[hi].accountSection
              && header.contents[hi].accountSection.accountItemSectionRenderer;
            if (!section || !section.contents) continue;
            for (var si = 0; si < section.contents.length; si++) {
              var item = section.contents[si].accountItem
                && section.contents[si].accountItem.accountItemRenderer;
              var picked = rfExtractAccountItem(item);
              if (picked.channelHandle) {
                channelHandle = picked.channelHandle;
                name = picked.name || name;
                avatarUrl = picked.avatarUrl || avatarUrl;
              } else {
                name = picked.name || name;
                avatarUrl = picked.avatarUrl || avatarUrl;
              }
            }
          }
        }
      } catch (e) {}
      return { name: name, channelHandle: channelHandle, avatarUrl: avatarUrl };
    }
    function rfWalkForChannelHandle(obj, depth, seen) {
      if (!obj || depth > 14) return null;
      if (typeof obj === "string") {
        return rfNormalizeHandle(obj);
      }
      if (typeof obj !== "object") return null;
      try {
        if (!seen) seen = new Set();
        if (seen.has(obj)) return null;
        seen.add(obj);
      } catch (e) {}
      var keys = Object.keys(obj);
      for (var i = 0; i < keys.length; i++) {
        var v = obj[keys[i]];
        if (typeof v === "string") {
          var hit = rfNormalizeHandle(v);
          if (hit) return hit;
        } else if (v && typeof v === "object") {
          var found = rfWalkForChannelHandle(v, depth + 1, seen);
          if (found) return found;
        }
      }
      return null;
    }
    function rfExplorerProfileFromDom() {
      var name = null;
      var channelHandle = null;
      try {
        var roots = document.querySelectorAll(
          "ytd-topbar-menu-button-renderer, #avatar-btn, ytd-active-account-participant-renderer, ytd-multi-page-menu-renderer, ytd-account-menu"
        );
        for (var r = 0; r < roots.length; r++) {
          var strings = roots[r].querySelectorAll("yt-formatted-string");
          for (var i = 0; i < strings.length; i++) {
            var tx = (strings[i].textContent || "").trim();
            var asHandle = rfHandleFromText(tx) || rfNormalizeHandle(tx);
            if (asHandle) {
              channelHandle = asHandle;
              continue;
            }
            if (!rfIsGenericProfileName(tx) && !name && tx.length > 1 && tx.length < 80) {
              name = tx;
            }
          }
          var scopedLinks = roots[r].querySelectorAll(
            'a[href*="/@"], a[href*="youtube.com/@"], a[href*="music.youtube.com/@"]'
          );
          for (var j = 0; j < scopedLinks.length; j++) {
            var h = rfHandleFromHref(scopedLinks[j].getAttribute("href") || "");
            if (h) {
              channelHandle = h;
              break;
            }
          }
          if (channelHandle) break;
        }
      } catch (e) {}
      return { name: name, channelHandle: channelHandle };
    }
    function rfHandleFromTopbarJson(tb) {
      if (!tb) return { channelHandle: null, source: null };
      var menuPick = rfScanAccountMenu(tb);
      if (menuPick.channelHandle) {
        return { channelHandle: menuPick.channelHandle, source: "account-menu" };
      }
      var avatarBtn = tb.avatarButton && tb.avatarButton.avatarButtonRenderer;
      if (avatarBtn) {
        var fromAvatar = rfExplorerAccountHandle(avatarBtn);
        if (fromAvatar) return { channelHandle: fromAvatar, source: "avatar-endpoint" };
      }
      var entry = tb.interactiveAccountEntryPointRenderer;
      if (entry && entry.buttonRenderer) {
        var fromEntry = rfExplorerAccountHandle(entry.buttonRenderer);
        if (fromEntry) return { channelHandle: fromEntry, source: "entry-endpoint" };
      }
      var menu = tb.accountMenu && tb.accountMenu.accountMenuRenderer;
      if (menu) {
        var walked = rfWalkForChannelHandle(menu, 0, null);
        if (walked) return { channelHandle: walked, source: "account-menu-walk" };
      }
      var topbarWalk = rfWalkForChannelHandle(tb, 0, null);
      if (topbarWalk) return { channelHandle: topbarWalk, source: "topbar-walk" };
      return { channelHandle: null, source: null };
    }
    function rfHasIdentity(name, channelHandle) {
      if (channelHandle) return true;
      return !!(name && !rfIsGenericProfileName(name));
    }
  `;
}

export function deepQueryHelper(): string {
  return `
    function rfDeepQuery(sel, root) {
      root = root || document;
      try {
        var direct = root.querySelector(sel);
        if (direct) return direct;
      } catch (e) {}
      var nodes;
      try { nodes = root.querySelectorAll("*"); } catch (e2) { return null; }
      for (var i = 0; i < nodes.length; i++) {
        var sr = nodes[i].shadowRoot;
        if (!sr) continue;
        var found = rfDeepQuery(sel, sr);
        if (found) return found;
      }
      return null;
    }
  `;
}
