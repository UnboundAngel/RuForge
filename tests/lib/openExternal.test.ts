import { beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.fn(() => Promise.resolve());
const openUrl = vi.fn(() => Promise.resolve());
const isLinux = vi.fn(() => true);

vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl }));
vi.mock("@/platformPaths", () => ({ isLinuxPlatform: () => isLinux() }));

const { openExternalUrl, installExternalLinkClicks } = await import("../../src/lib/openExternal");

class FakeAnchor {
  constructor(
    public href: string,
    public target = "",
  ) {}
}

type Click = { preventDefault: () => void } & Record<string, unknown>;

function click(anchor: FakeAnchor, keys: Partial<Record<"ctrlKey" | "shiftKey" | "altKey" | "metaKey", boolean>> = {}): Click {
  return {
    defaultPrevented: false,
    button: 0,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    metaKey: false,
    ...keys,
    composedPath: () => [anchor],
    preventDefault: vi.fn(),
  };
}

describe("installExternalLinkClicks", () => {
  it("sends new-tab and modifier clicks on web links to the browser on Linux", () => {
    isLinux.mockReturnValue(true);
    invoke.mockClear();
    const listeners: ((e: Click) => void)[] = [];
    vi.stubGlobal("HTMLAnchorElement", FakeAnchor);
    vi.stubGlobal("window", { addEventListener: (_: string, fn: (e: Click) => void) => listeners.push(fn) });
    installExternalLinkClicks();
    const onClick = listeners[0];

    const blank = click(new FakeAnchor("https://sponsor.ajay.app/", "_blank"));
    onClick(blank);
    expect(blank.preventDefault).toHaveBeenCalled();
    expect(invoke).toHaveBeenCalledWith("open_external_url", { url: "https://sponsor.ajay.app/" });

    const plain = click(new FakeAnchor("https://ruforge.app/"));
    onClick(plain);
    expect(plain.preventDefault).not.toHaveBeenCalled();
    onClick(click(new FakeAnchor("https://ruforge.app/"), { ctrlKey: true }));
    expect(invoke).toHaveBeenCalledTimes(2);

    const local = click(new FakeAnchor("file:///etc/passwd", "_blank"));
    onClick(local);
    expect(local.preventDefault).not.toHaveBeenCalled();
    expect(invoke).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it("leaves links to the opener plugin on Windows", () => {
    isLinux.mockReturnValue(false);
    const addEventListener = vi.fn();
    vi.stubGlobal("window", { addEventListener });
    installExternalLinkClicks();
    expect(addEventListener).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe("openExternalUrl", () => {
  beforeEach(() => {
    invoke.mockClear();
    openUrl.mockClear();
  });

  it("routes web links through the Rust command on Linux", async () => {
    isLinux.mockReturnValue(true);
    await openExternalUrl(" https://ruforge.app/changelog ");
    expect(invoke).toHaveBeenCalledWith("open_external_url", { url: "https://ruforge.app/changelog" });
    expect(openUrl).not.toHaveBeenCalled();
  });

  it("never sends a local path or other scheme to the Rust command", async () => {
    isLinux.mockReturnValue(true);
    for (const bad of ["/home/me/.ssh", "file:///etc/passwd", "javascript:alert(1)", "mailto:a@b.c", ""]) {
      await expect(openExternalUrl(bad)).rejects.toThrow();
    }
    expect(invoke).not.toHaveBeenCalled();
  });

  it("keeps the opener plugin on Windows", async () => {
    isLinux.mockReturnValue(false);
    await openExternalUrl("https://ruforge.app");
    expect(openUrl).toHaveBeenCalledWith("https://ruforge.app");
    expect(invoke).not.toHaveBeenCalled();
  });
});
