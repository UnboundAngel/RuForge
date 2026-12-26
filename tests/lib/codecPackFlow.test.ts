import { afterEach, describe, expect, it, vi } from "vitest";

const invoke = vi.fn((_cmd: string) => Promise.resolve());
const notify = vi.fn((_message: string, _kind?: string, _action?: unknown) => 1);

vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@/lib/toolsInstallFlow", () => ({
  refreshToolsStatus: () =>
    Promise.resolve({ codecPack: { installed: false, canAutoInstall: true, terminalAvailable: true } }),
}));
vi.mock("@/store/ruforgeStore", () => ({
  useRuforgeStore: { getState: () => ({ notify, dismissNotification: vi.fn() }) },
}));
vi.mock("@/store/toolsInstallStore", () => ({
  useToolsInstallStore: { setState: vi.fn(), getState: () => ({ fraction: 0, tool: null }) },
}));

vi.stubGlobal("window", globalThis);
const { applyCodecPackProgress } = await import("../../src/lib/codecPackFlow");

describe("applyCodecPackProgress", () => {
  afterEach(() => {
    vi.useRealTimers();
    invoke.mockClear();
    notify.mockClear();
  });

  it("moves to the terminal when pkexec has no polkit agent", async () => {
    vi.useFakeTimers();
    applyCodecPackProgress({ phase: "error", error: "no_polkit_agent" });
    await vi.waitFor(() => expect(invoke).toHaveBeenCalledWith("install_codec_pack_in_terminal"));
    expect(invoke).not.toHaveBeenCalledWith("install_codec_pack");
    await vi.waitFor(() => expect(notify).toHaveBeenCalledWith(expect.stringContaining("terminal"), "progress"));
    expect(notify.mock.calls.some(([, kind]) => kind === "error")).toBe(false);
  });

  it("still reports other failures with the terminal offer", () => {
    applyCodecPackProgress({ phase: "error", error: "Install was cancelled or not authorized." });
    expect(notify).toHaveBeenCalledWith("Install was cancelled or not authorized.", "error", expect.anything());
  });
});
