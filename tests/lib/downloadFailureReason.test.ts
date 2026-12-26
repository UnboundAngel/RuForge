import { describe, expect, it } from "vitest";
import {
  classifyDownloadFailure,
  downloadFailureLine,
  downloadFailureNotice,
  plainDownloadFailureMessage,
  shouldAutoRetryFailure,
} from "../../src/lib/downloadFailureReason";

const BOT_TOAST =
  "Download failed: [youtube] Nw4ZmqaaeTg: Sign in to confirm you're not a bot. This helps protect our community. Learn more\n\nFull yt-dlp log (exit code 1):\n[youtube] Extracting URL: https://www.youtube.com/watch?v=Nw4ZmqaaeTg\nWARNING: [youtube] Unable to download webpage: timed out\nERROR: [youtube] Nw4ZmqaaeTg: Sign in to confirm you're not a bot. This helps protect our community. Learn more";
const BOT_CLI =
  "ERROR: [youtube] Nw4ZmqaaeTg: Sign in to confirm you\u2019re not a bot. Use --cookies-from-browser or --cookies for the authentication. See  https://github.com/yt-dlp/yt-dlp/wiki/FAQ#how-do-i-pass-cookies-to-yt-dlp  for how to manually pass cookies. Also see  https://github.com/yt-dlp/yt-dlp/wiki/Extractors#exporting-youtube-cookies  for tips on effectively exporting YouTube cookies";
const RATE_LIMITED =
  "ERROR: [youtube] dQw4w9WgXcQ: This content isn't available, try again later. The current session has been rate-limited by YouTube for up to an hour. It is recommended to use `-t sleep` to add a delay between video requests to avoid exceeding the rate limit.";

describe("classifyDownloadFailure", () => {
  it.each([
    ["ERROR: [youtube] abc: Private video. Sign in if you've been granted access to this video", "private"],
    ["ERROR: [youtube] abc: Video unavailable. This video has been removed by the uploader", "deleted"],
    ["ERROR: [youtube] abc: Video unavailable. This video is no longer available because the YouTube account associated with this video has been terminated.", "deleted"],
    ["ERROR: [youtube] abc: Join this channel to get access to members-only content like this video, and other exclusive perks.", "members_only"],
    ["ERROR: [youtube] abc: This video is available to this channel's members on level: Tier 1 (or any higher level). Join this YouTube channel from your computer or Android app.", "members_only"],
    ["ERROR: [youtube] abc: Sign in to confirm your age. This video may be inappropriate for some users.", "age_restricted"],
    [BOT_TOAST, "bot_check"],
    [BOT_CLI, "bot_check"],
    [RATE_LIMITED, "rate_limited"],
    ["ERROR: Unable to download webpage: HTTP Error 429: Too Many Requests (caused by <HTTPError 429: Too Many Requests>)", "rate_limited"],
    ["ERROR: [youtube] abc: Video unavailable. The uploader has not made this video available in your country", "region_blocked"],
    ["ERROR: [youtube] abc: Requested format is not available. Use --list-formats for a list of available formats", "format_unavailable"],
    ["ERROR: Unable to download webpage: <urlopen error timed out>", "network"],
    ["something strange", "other"],
    ["", "other"],
  ])("%s -> %s", (raw, kind) => {
    expect(classifyDownloadFailure(raw)).toBe(kind);
  });

  it("reads only the headline, not the log under it", () => {
    expect(classifyDownloadFailure("Download failed: weird thing\n\nFull yt-dlp log:\nWARNING: connection reset")).toBe("other");
  });

  it("classifies its own plain messages the same way", () => {
    for (const raw of [
      "Private video. Sign in if you've been granted access",
      "Video unavailable",
      "members-only content",
      "Sign in to confirm your age",
      "not available in your country",
      "connection reset",
      BOT_TOAST,
      RATE_LIMITED,
      "Requested format is not available",
    ]) {
      const kind = classifyDownloadFailure(raw);
      expect(classifyDownloadFailure(plainDownloadFailureMessage(raw))).toBe(kind);
    }
  });

  it("keeps unknown errors verbatim", () => {
    expect(plainDownloadFailureMessage("weird failure")).toBe("weird failure");
  });
});

describe("downloadFailureLine", () => {
  it("strips yt-dlp's prefixes from unknown errors", () => {
    expect(downloadFailureLine("Download failed: [youtube] abc123: Something odd happened\n\nFull yt-dlp log:\n...")).toBe(
      "Something odd happened",
    );
    expect(downloadFailureLine("ERROR: [generic] xyz: Unsupported URL: https://example.com")).toBe(
      "Unsupported URL: https://example.com",
    );
  });

  it("gives the plain reason for known errors", () => {
    expect(downloadFailureLine(BOT_TOAST)).toBe(plainDownloadFailureMessage(BOT_TOAST));
  });
});

describe("downloadFailureNotice", () => {
  it("offers Sign in for a bot check while downloads have no sign-in", () => {
    const notice = downloadFailureNotice(BOT_TOAST, "signed-out");
    expect(notice.kind).toBe("bot_check");
    expect(notice.action).toBe("sign-in");
    expect(notice.message).not.toMatch(/\[youtube\]|Nw4ZmqaaeTg/);
    expect(notice.many(12)).toMatch(/^12 videos need you signed in/);
  });

  it("does not loop back to Sign in once signed in", () => {
    const notice = downloadFailureNotice(BOT_CLI, "signed-in");
    expect(notice.action).toBe("retry");
    expect(notice.message).toMatch(/even signed in/);
  });

  it("points at the other browser when cookies come from there", () => {
    const notice = downloadFailureNotice(BOT_CLI, "other-source");
    expect(notice.action).toBe("retry");
    expect(notice.message).toMatch(/browser RuForge reads/);
  });

  it("offers no action where retrying cannot help", () => {
    expect(downloadFailureNotice("ERROR: [youtube] abc: Private video", "signed-out").action).toBeNull();
    expect(downloadFailureNotice("ERROR: [youtube] abc: Video unavailable", "signed-in").action).toBeNull();
    expect(downloadFailureNotice("Requested format is not available", "signed-out").action).toBeNull();
    expect(downloadFailureNotice("Sign in to confirm your age", "signed-in").action).toBeNull();
  });

  it("keeps unknown errors readable without yt-dlp's prefixes", () => {
    const notice = downloadFailureNotice("Download failed: [youtube] abc: Something odd\n\nFull yt-dlp log:\n...", "signed-out");
    expect(notice).toMatchObject({ kind: "other", message: "Download failed: Something odd", action: "retry" });
    expect(notice.many(3)).toBe("3 downloads failed: Something odd");
    expect(downloadFailureNotice("Download failed (exit code 1)", "signed-out").message).toBe("Download failed (exit code 1)");
    expect(downloadFailureNotice("", "signed-out").message).toBe("Download failed.");
  });
});

describe("shouldAutoRetryFailure", () => {
  it("skips reasons a retry right away cannot fix", () => {
    expect(shouldAutoRetryFailure("failed", "Private video")).toBe(false);
    expect(shouldAutoRetryFailure("failed", "Video unavailable")).toBe(false);
    expect(shouldAutoRetryFailure("failed", "members-only content")).toBe(false);
    expect(shouldAutoRetryFailure("failed", BOT_TOAST)).toBe(false);
    expect(shouldAutoRetryFailure("failed", plainDownloadFailureMessage(BOT_TOAST))).toBe(false);
    expect(shouldAutoRetryFailure("failed", RATE_LIMITED)).toBe(false);
  });

  it("retries transient failures and timeouts", () => {
    expect(shouldAutoRetryFailure("failed", "connection reset")).toBe(true);
    expect(shouldAutoRetryFailure("failed", "unknown")).toBe(true);
    expect(shouldAutoRetryFailure("timed_out", "Private video")).toBe(true);
  });
});
