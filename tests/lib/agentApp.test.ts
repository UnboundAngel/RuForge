import { describe, expect, it } from "vitest";
import { describeAgentApp, describeLastCapture, type AgentAppStatus } from "../../src/lib/agentApp";

const base: AgentAppStatus = {
  available: true,
  isAgent: false,
  running: false,
  pid: null,
  port: 9223,
  startedAt: null,
  stoppedAt: null,
  libraryItems: null,
  lastCapture: null,
};

describe("describeAgentApp", () => {
  it("says it never ran when there is no state", () => {
    expect(describeAgentApp(base)).toBe("Not running. It has never run from this checkout.");
  });

  it("names the port and library while running", () => {
    const now = Date.now();
    const text = describeAgentApp({ ...base, running: true, pid: 1, startedAt: now, libraryItems: 24 });
    expect(text).toMatch(/^Running off-screen on port 9223 since .+, with 24 library items\.$/);
  });

  it("uses the latest of start and stop when stopped", () => {
    const now = Date.now();
    const text = describeAgentApp({ ...base, startedAt: now - 3 * 3_600_000, stoppedAt: now - 5 * 60_000 });
    expect(text).toBe("Not running. Last ran 5 mins ago.");
  });

  it("tells the agent copy to use the dev window", () => {
    expect(describeAgentApp({ ...base, isAgent: true, running: true })).toMatch(/^This window is the agent app\./);
  });
});

describe("describeLastCapture", () => {
  it("has nothing to open before any capture", () => {
    expect(describeLastCapture(base)).toEqual({
      title: "Last shot",
      description: "No agent has shot or recorded it yet.",
      file: null,
    });
  });

  it("hands over the Bug screenshots file for a filed clip", () => {
    const at = Date.now() - 10 * 60_000;
    const last = describeLastCapture({ ...base, lastCapture: { tool: "record", name: "queue", at, file: "agent_queue_1.mp4" } });
    expect(last).toEqual({ title: "Last clip", description: "queue, 10 mins ago.", file: "agent_queue_1.mp4" });
  });

  it("says where an unfiled shot lives", () => {
    const last = describeLastCapture({ ...base, lastCapture: { tool: "shot", name: null, at: Date.now() } });
    expect(last.file).toBeNull();
    expect(last.description).toBe("Unnamed, just now. Only in the repo's .screenshots folder.");
  });
});
