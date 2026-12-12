import type { PagesHandler } from "../_shared/types";

const REPO_API = "https://api.github.com/repos/UnboundAngel/RuForge";
const CACHE_SECONDS = 3600;

// Workers share egress IPs, so GitHub's 60/hour anonymous limit is shared too; the edge cache
// keeps us to about one call per colo per hour, and a miss just hides the count on the page.
type CfInit = RequestInit & { cf: { cacheTtl: number; cacheEverything: boolean } };

function json(body: unknown, status: number, maxAge: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": `public, max-age=${maxAge}` },
  });
}

export const onRequestGet: PagesHandler = async () => {
  const init: CfInit = {
    headers: { accept: "application/vnd.github+json", "user-agent": "ruforge.app" },
    cf: { cacheTtl: CACHE_SECONDS, cacheEverything: true },
  };
  try {
    const res = await fetch(REPO_API, init);
    if (!res.ok) return json({ error: "upstream" }, 502, 60);
    const { stargazers_count } = (await res.json()) as { stargazers_count?: unknown };
    if (typeof stargazers_count !== "number") return json({ error: "upstream" }, 502, 60);
    return json({ stars: stargazers_count }, 200, 600);
  } catch {
    return json({ error: "upstream" }, 502, 60);
  }
};
