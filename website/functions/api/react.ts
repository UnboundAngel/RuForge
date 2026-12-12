import { todayUtc } from "../_shared/announcements";
import { sha256Hex } from "../_shared/hash";
import type { Env, PagesHandler } from "../_shared/types";

// Sneak peeks in What's new and the reactions each accepts. Anything else is refused, so the
// table only ever holds these rows. Mirrored in src-tauri/src/announcements/react.rs.
const PEEKS: Record<string, readonly string[]> = {
  achievements: ["fire", "starstruck", "eyes"],
  equalizer: ["fire", "starstruck", "eyes"],
};

const CHANGES_PER_IP_PER_DAY = 30;
const VOTER_RE = /^[0-9a-f]{32}$/;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

const fail = (status: number, error: string) => json({ error }, status);

// Shares the poll tables under a prefix no signed poll id can take.
const rowId = (peek: string) => `peek:${peek}`;

const voterHashFor = (env: Env, voter: string, peek: string) => sha256Hex(`${voter}:${rowId(peek)}:${env.VOTE_SALT}`);

async function results(env: Env, peek: string, voterHash: string | null): Promise<Response> {
  const rows = await env.POLLS.prepare("SELECT option_id, COUNT(*) AS n FROM votes WHERE poll_id = ? GROUP BY option_id")
    .bind(rowId(peek))
    .all<{ option_id: string; n: number }>();
  const byId = new Map(rows.results.map((r) => [r.option_id, r.n]));
  const counts = Object.fromEntries(PEEKS[peek].map((r) => [r, byId.get(r) ?? 0]));
  const mine = voterHash
    ? await env.POLLS.prepare("SELECT option_id FROM votes WHERE poll_id = ? AND voter = ?")
        .bind(rowId(peek), voterHash)
        .first<{ option_id: string }>()
    : null;
  return json({ counts, picked: mine?.option_id ?? null });
}

export const onRequestGet: PagesHandler = async ({ request, env }) => {
  const url = new URL(request.url);
  const peek = url.searchParams.get("peek") ?? "";
  if (!PEEKS[peek]) return fail(404, "unknown_peek");
  const voter = url.searchParams.get("voter") ?? "";
  return results(env, peek, VOTER_RE.test(voter) ? await voterHashFor(env, voter, peek) : null);
};

export const onRequestPost: PagesHandler = async ({ request, env }) => {
  let body: { peek?: unknown; reaction?: unknown; voter?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail(400, "bad_json");
  }
  const { peek, reaction, voter } = body;
  if (typeof peek !== "string" || !PEEKS[peek]) return fail(404, "unknown_peek");
  if (typeof voter !== "string" || !VOTER_RE.test(voter)) return fail(400, "bad_request");
  if (reaction !== null && (typeof reaction !== "string" || !PEEKS[peek].includes(reaction))) {
    return fail(400, "unknown_reaction");
  }

  const ipHash = await sha256Hex(`${request.headers.get("CF-Connecting-IP") ?? "unknown"}:${env.VOTE_SALT}`);
  const day = todayUtc();
  const used = await env.POLLS.prepare("SELECT n FROM ip_counts WHERE poll_id = ? AND ip_hash = ? AND day = ?")
    .bind(rowId(peek), ipHash, day)
    .first<{ n: number }>();
  if ((used?.n ?? 0) >= CHANGES_PER_IP_PER_DAY) return fail(429, "rate_limited");

  const voterHash = await voterHashFor(env, voter, peek);
  const write =
    reaction === null
      ? env.POLLS.prepare("DELETE FROM votes WHERE poll_id = ? AND voter = ?").bind(rowId(peek), voterHash)
      : env.POLLS.prepare(
          "INSERT INTO votes (poll_id, voter, option_id, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(poll_id, voter) DO UPDATE SET option_id = excluded.option_id",
        ).bind(rowId(peek), voterHash, reaction, Math.floor(Date.now() / 1000));
  await env.POLLS.batch([
    write,
    env.POLLS.prepare(
      "INSERT INTO ip_counts (poll_id, ip_hash, day, n) VALUES (?, ?, ?, 1) ON CONFLICT(poll_id, ip_hash, day) DO UPDATE SET n = n + 1",
    ).bind(rowId(peek), ipHash, day),
  ]);
  return results(env, peek, voterHash);
};
