export type DownloadFailureKind =
  | "private"
  | "deleted"
  | "members_only"
  | "age_restricted"
  | "bot_check"
  | "rate_limited"
  | "format_unavailable"
  | "region_blocked"
  | "network"
  | "other";

type Rule = { kind: DownloadFailureKind; test: RegExp; message: string; many: (n: number) => string };

// Order matters: a private video's text also mentions "sign in", removed videos say "unavailable",
// YouTube's rate limit reads "isn't available, try again later" and a 429 comes as "Unable to download".
const RULES: Rule[] = [
  {
    kind: "private",
    test: /private video|this video is private/i,
    message: "Private video. Only its owner can watch it.",
    many: (n) => `${n} videos are private, so only their owners can watch them.`,
  },
  {
    kind: "bot_check",
    test: /not a bot/i,
    message: "YouTube wants you signed in. Sign in once and RuForge can grab this one.",
    many: (n) => `${n} videos need you signed in. Sign in once and RuForge can grab them.`,
  },
  {
    kind: "members_only",
    test: /members-only|members only|join this channel|channel membership|channel's members/i,
    message: "Members-only video. Sign in with an account that's a member to download it.",
    many: (n) => `${n} videos are members-only. Sign in with an account that's a member to download them.`,
  },
  {
    kind: "age_restricted",
    test: /confirm your age|age-restricted|age restricted|inappropriate for some users/i,
    message: "Age-restricted video. Sign in with an adult account to download it.",
    many: (n) => `${n} videos are age-restricted. Sign in with an adult account to download them.`,
  },
  {
    kind: "rate_limited",
    test: /http error 429|too many requests|rate-limited|rate limited|try again later/i,
    message: "YouTube is limiting downloads for a while. Give it up to an hour, then retry.",
    many: (n) => `YouTube is limiting downloads, so ${n} videos stopped. Give it up to an hour, then retry.`,
  },
  {
    kind: "region_blocked",
    test: /in your country|not available in your region|geo.?restrict|region.?blocked|blocked it in/i,
    message: "Not available in your region.",
    many: (n) => `${n} videos aren't available in your region.`,
  },
  {
    kind: "format_unavailable",
    test: /requested format (is )?not available/i,
    message: "This video doesn't come in the quality you picked. Pick another one and try again.",
    many: (n) => `${n} videos don't come in the quality you picked. Pick another one and try again.`,
  },
  {
    kind: "deleted",
    test: /video unavailable|has been removed|was removed|deleted|no longer available|account .* terminated|video is unavailable|this video is not available/i,
    message: "Deleted or unavailable video.",
    many: (n) => `${n} videos are deleted or unavailable.`,
  },
  {
    kind: "network",
    test: /timed out|timeout|connection (reset|aborted|refused)|network|unable to download|temporary failure|name resolution|http error 5\d\d|read error|ssl/i,
    message: "Network problem or timeout. Try again.",
    many: (n) => `${n} downloads hit a network problem or timeout. Try again.`,
  },
];

/** Reasons that cannot change by retrying right away; the auto-retry sweep leaves these alone. */
const NO_AUTO_RETRY: ReadonlySet<DownloadFailureKind> = new Set([
  "private",
  "deleted",
  "members_only",
  "age_restricted",
  "bot_check",
  "rate_limited",
  "format_unavailable",
]);

const SIGN_IN_KINDS: ReadonlySet<DownloadFailureKind> = new Set(["bot_check", "members_only", "age_restricted"]);
const NO_ACTION_KINDS: ReadonlySet<DownloadFailureKind> = new Set(["private", "deleted", "region_blocked", "format_unavailable"]);

/** Classified on the headline only: the full yt-dlp log under it repeats warnings that would misfile it. */
function headline(raw: string | null | undefined): string {
  return (raw ?? "").trim().split("\n")[0].trim();
}

export function classifyDownloadFailure(raw: string | null | undefined): DownloadFailureKind {
  const text = headline(raw);
  if (!text) return "other";
  // A stored plain message must read back as its own kind.
  const own = RULES.find((r) => r.message === text) ?? RULES.find((r) => r.test.test(text));
  return own?.kind ?? "other";
}

/** Plain-language reason for known failures; unknown errors keep their original text. */
export function plainDownloadFailureMessage(raw: string | null | undefined): string | null {
  const kind = classifyDownloadFailure(raw);
  if (kind === "other") return raw ?? null;
  return RULES.find((r) => r.kind === kind)?.message ?? raw ?? null;
}

/** One line for a toast or bell row: the plain reason, or yt-dlp's own line without its `ERROR: [youtube] id:` noise. */
export function downloadFailureLine(raw: string | null | undefined): string {
  const kind = classifyDownloadFailure(raw);
  if (kind !== "other") return RULES.find((r) => r.kind === kind)!.message;
  return headline(raw)
    .replace(/^Download failed(?: \([^)]*\))?:\s*/i, "")
    .replace(/^ERROR:\s*/i, "")
    .replace(/^\[[^\]]+\]\s+[^\s:]+:\s*/, "");
}

/** `timed_out` jobs retry; failed jobs retry unless the reason is permanent. */
export function shouldAutoRetryFailure(
  status: "failed" | "timed_out",
  raw: string | null | undefined,
): boolean {
  if (status === "timed_out") return true;
  return !NO_AUTO_RETRY.has(classifyDownloadFailure(raw));
}

/**
 * Where downloads get their YouTube sign-in: none yet (or the Explorer one, signed out), the
 * Explorer's signed-in session, or another browser / cookies file RuForge cannot sign into.
 */
export type DownloadYoutubeAuth = "signed-out" | "signed-in" | "other-source";

export type DownloadFailureNotice = {
  kind: DownloadFailureKind;
  message: string;
  many: (n: number) => string;
  action: "sign-in" | "retry" | null;
};

const BOT_SIGNED_IN: Pick<DownloadFailureNotice, "message" | "many"> = {
  message: "YouTube still wants a bot check, even signed in. Give it a few minutes, then retry.",
  many: (n) => `${n} videos hit a bot check, even signed in. Give it a few minutes, then retry.`,
};

const BOT_OTHER_SOURCE: Pick<DownloadFailureNotice, "message" | "many"> = {
  message: "YouTube wants you signed in. Sign in on the browser RuForge reads, then retry.",
  many: (n) => `${n} videos need you signed in. Sign in on the browser RuForge reads, then retry.`,
};

function signInNotice(rule: Rule, auth: DownloadYoutubeAuth): DownloadFailureNotice {
  const base = { kind: rule.kind, message: rule.message, many: rule.many };
  if (auth === "signed-out") return { ...base, action: "sign-in" };
  if (rule.kind !== "bot_check") return { ...base, action: auth === "other-source" ? "retry" : null };
  return { ...base, ...(auth === "signed-in" ? BOT_SIGNED_IN : BOT_OTHER_SOURCE), action: "retry" };
}

/** Toast and bell copy plus the one action that can actually fix it. Unknown errors keep their own line. */
export function downloadFailureNotice(raw: string | null | undefined, auth: DownloadYoutubeAuth): DownloadFailureNotice {
  const kind = classifyDownloadFailure(raw);
  const rule = RULES.find((r) => r.kind === kind);
  if (!rule) {
    const line = downloadFailureLine(raw);
    const reason = /^download failed/i.test(line) ? "" : line;
    const message = reason ? `Download failed: ${reason}` : line || "Download failed.";
    return { kind, message, many: (n) => `${n} downloads failed${reason ? `: ${reason}` : "."}`, action: "retry" };
  }
  if (SIGN_IN_KINDS.has(kind)) return signInNotice(rule, auth);
  return { kind, message: rule.message, many: rule.many, action: NO_ACTION_KINDS.has(kind) ? null : "retry" };
}
