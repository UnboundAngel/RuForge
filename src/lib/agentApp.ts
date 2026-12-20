import { invoke } from "@tauri-apps/api/core";
import { formatRelativePlayed } from "./musicRelativeTime";

export type AgentAppStatus = {
  available: boolean;
  isAgent: boolean;
  running: boolean;
  pid: number | null;
  port: number;
  startedAt: number | null;
  stoppedAt: number | null;
  libraryItems: number | null;
  /** `file` names the copy in the dev window's Bug screenshots folder; null when filing it failed or predates it. */
  lastCapture: { tool: string; name: string | null; at: number; file?: string | null } | null;
};

export const readAgentAppStatus = () => invoke<AgentAppStatus>("agent_app_status");

export const runAgentApp = (action: "start" | "stop") =>
  invoke<{ ok: boolean; hint: string }>("agent_app_run", { action });

/** Pasted into any agent chat, so it works without this repo's private agent docs. */
export const AGENT_APP_PROMPT = `RuForge screenshots and clips come from a hidden agent app; my own dev window cannot be driven. From the repo root:

1. node scripts/dev/shot.mjs <name> [steps] for a screenshot,
   or node scripts/dev/record.mjs <name> [steps] for a clip.
   Both start the agent app if it is down. It needs a debug build; if there is none, run npm run dev:app first.
2. node scripts/dev/dev-logs.mjs to read my dev window's console and Rust logs (read-only; --level warn, --follow).
3. node scripts/dev/agent-app.mjs stop when you are done.

Each script prints its usage with --help. Every shot and clip also lands in my dev window's Settings > Debugging > Bug screenshots. The agent app runs off-screen with its own profile and its own sample library, so nothing you click there touches my data. After a Rust change, stop and start it again once the debug build is rebuilt. Leave overlays off there (island, miniplayer, game overlay): they open on my real screen.`;

function clock(ts: number): string {
  const sameDay = new Date(ts).toDateString() === new Date().toDateString();
  const time = new Date(ts).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return sameDay ? time : `${new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" })}, ${time}`;
}

/** The row under Status: what the agents last shot or recorded, and whether Bug screenshots has a copy to open. */
export function describeLastCapture(s: AgentAppStatus): { title: string; description: string; file: string | null } {
  const c = s.lastCapture;
  if (!c) return { title: "Last shot", description: "No agent has shot or recorded it yet.", file: null };
  const when = `${c.name ?? "Unnamed"}, ${formatRelativePlayed(c.at)}.`;
  return {
    title: c.tool === "record" ? "Last clip" : "Last shot",
    description: c.file ? when : `${when} Only in the repo's .screenshots folder.`,
    file: c.file ?? null,
  };
}

export function describeAgentApp(s: AgentAppStatus): string {
  if (s.isAgent) return "This window is the agent app. Start and stop it from your own dev window.";
  if (s.running) {
    const since = s.startedAt ? ` since ${clock(s.startedAt)}` : "";
    const library = s.libraryItems ? `, with ${s.libraryItems} library items` : "";
    return `Running off-screen on port ${s.port}${since}${library}.`;
  }
  const last = Math.max(s.stoppedAt ?? 0, s.startedAt ?? 0);
  if (!last) return "Not running. It has never run from this checkout.";
  return `Not running. Last ran ${formatRelativePlayed(last)}.`;
}
