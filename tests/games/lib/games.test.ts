import { describe, expect, it } from "vitest";
import {
  autoGhostReducer,
  BUILTIN_GAMES,
  clampPreviewRect,
  draftMatchesGame,
  gameExeTaken,
  INITIAL_AUTO_GHOST,
  layoutFromPreviewRect,
  layoutPreviewRect,
  layoutWindowRect,
  nearestCorner,
  normalizeGames,
  pickTargetMonitor,
  type AutoGhostState,
} from "../../../src/games/lib/games";

const monitor = { x: 0, y: 0, width: 1920, height: 1080 };

function mon(x: number, y: number, width: number, height: number, scaleFactor = 1) {
  return { position: { x, y }, size: { width, height }, scaleFactor };
}

describe("pickTargetMonitor", () => {
  const primary = mon(0, 0, 1920, 1080);
  const left = mon(-2560, 0, 2560, 1440);
  const hiDpi = mon(1920, 0, 3840, 2160, 1.5);

  it("matches a monitor to the left of primary by center (negative x)", () => {
    const gameMonitor = { x: -2560, y: 0, width: 2560, height: 1440 };
    const r = pickTargetMonitor([primary, left], gameMonitor, primary);
    expect(r).toEqual({ target: left, branch: "matched-center" });
  });

  it("matches a hi-dpi secondary by center", () => {
    const gameMonitor = { x: 1920, y: 0, width: 3840, height: 2160 };
    const r = pickTargetMonitor([primary, hiDpi], gameMonitor, primary);
    expect(r).toEqual({ target: hiDpi, branch: "matched-center" });
  });

  it("matches when the rect center is inside a monitor but top-left is not equal", () => {
    const gameMonitor = { x: 1921, y: 1, width: 3838, height: 2158 };
    const r = pickTargetMonitor([primary, hiDpi], gameMonitor, primary);
    expect(r).toEqual({ target: hiDpi, branch: "matched-center" });
  });

  it("falls back to exact position when the center is outside every monitor", () => {
    // Huge bogus size puts the center off every display; top-left still equals `left`.
    const gameMonitor = { x: -2560, y: 0, width: 10000, height: 10000 };
    const r = pickTargetMonitor([primary, left], gameMonitor, primary);
    expect(r).toEqual({ target: left, branch: "matched-exact-position" });
  });

  it("falls back when nothing matches", () => {
    const gameMonitor = { x: 99999, y: 99999, width: 100, height: 100 };
    const r = pickTargetMonitor([primary, left], gameMonitor, primary);
    expect(r).toEqual({ target: primary, branch: "fallback-no-match" });
  });

  it("falls back when there is no game monitor", () => {
    const r = pickTargetMonitor([primary, left], null, primary);
    expect(r).toEqual({ target: primary, branch: "fallback-no-game-monitor" });
  });
});

describe("nearestCorner", () => {
  it("snaps by the window center", () => {
    expect(nearestCorner({ x: 10, y: 10, width: 400, height: 300 }, monitor)).toBe("tl");
    expect(nearestCorner({ x: 1500, y: 10, width: 400, height: 300 }, monitor)).toBe("tr");
    expect(nearestCorner({ x: 10, y: 700, width: 400, height: 300 }, monitor)).toBe("bl");
    expect(nearestCorner({ x: 1500, y: 700, width: 400, height: 300 }, monitor)).toBe("br");
  });

  it("works on a monitor left of the primary", () => {
    const left = { x: -2560, y: 0, width: 2560, height: 1440 };
    expect(nearestCorner({ x: -600, y: 1000, width: 500, height: 300 }, left)).toBe("br");
    expect(nearestCorner({ x: -2500, y: 20, width: 500, height: 300 }, left)).toBe("tl");
  });
});

describe("layoutPreviewRect", () => {
  it("scales a corner layout onto the editor stage", () => {
    const stage = { width: 960, height: 540 };
    expect(layoutPreviewRect({ corner: "br", width: 480, height: 270 }, stage)).toEqual({
      x: (1920 - 16 - 480) * 0.5,
      y: (1080 - 16 - 270) * 0.5,
      width: 240,
      height: 135,
    });
  });

  it("clamps a free-drag preview inside the stage", () => {
    expect(
      clampPreviewRect({ x: -40, y: 500, width: 200, height: 100 }, { width: 400, height: 300 }, 200, 100),
    ).toEqual({
      x: 0,
      y: 200,
      width: 200,
      height: 100,
    });
  });

  it("round-trips a free position through layoutFromPreviewRect", () => {
    const stage = { width: 1920, height: 1080 };
    const layout = layoutFromPreviewRect(
      { x: 200, y: 100, width: 480, height: 270 },
      stage,
      { width: 1920, height: 1080 },
      0.6,
    );
    expect(layout).toMatchObject({ x: 200, y: 100, width: 480, height: 270, opacity: 0.6, corner: "tl" });
    expect(layoutPreviewRect(layout, stage)).toEqual({ x: 200, y: 100, width: 480, height: 270 });
  });
});

describe("layoutWindowRect", () => {
  it("places each corner with a 16px margin", () => {
    const size = { width: 640, height: 360 };
    expect(layoutWindowRect({ corner: "tl", ...size }, monitor, 1)).toEqual({
      x: 16,
      y: 16,
      width: 640,
      height: 360,
    });
    expect(layoutWindowRect({ corner: "br", ...size }, monitor, 1)).toEqual({
      x: 1920 - 16 - 640,
      y: 1080 - 16 - 360,
      width: 640,
      height: 360,
    });
  });

  it("scales logical size and margin to physical px on the target monitor", () => {
    const hiDpi = { x: 1920, y: 0, width: 3840, height: 2160 };
    expect(layoutWindowRect({ corner: "tr", width: 640, height: 360 }, hiDpi, 1.5)).toEqual({
      x: 1920 + 3840 - 24 - 960,
      y: 24,
      width: 960,
      height: 540,
    });
  });

  it("clamps a layout larger than the monitor", () => {
    const small = { x: 0, y: 0, width: 800, height: 600 };
    const r = layoutWindowRect({ corner: "bl", width: 2000, height: 2000 }, small, 1);
    expect(r).toEqual({ x: 16, y: 16, width: 768, height: 568 });
  });

  it("uses free x/y when present instead of the corner", () => {
    expect(
      layoutWindowRect({ corner: "br", x: 120, y: 80, width: 400, height: 225 }, monitor, 1),
    ).toEqual({ x: 120, y: 80, width: 400, height: 225 });
  });
});

describe("normalizeGames", () => {
  it("always includes built-ins, enabled with auto-ghost on by default", () => {
    const games = normalizeGames(undefined);
    expect(games.map((g) => g.id)).toEqual(BUILTIN_GAMES.map((g) => g.id));
    expect(games.every((g) => g.enabled && g.autoGhost)).toBe(true);
  });

  it("keeps built-in toggles and layout but not edits to their match rule", () => {
    const games = normalizeGames([
      {
        id: "minecraft-java",
        name: "Hacked",
        exe: "evil.exe",
        enabled: false,
        autoGhost: false,
        layout: { corner: "br", width: 640, height: 360, opacity: 0.6 },
      },
    ]);
    const java = games.find((g) => g.id === "minecraft-java")!;
    expect(java.exe).toBe("javaw.exe");
    expect(java.name).toBe("Minecraft Java");
    expect(java.enabled).toBe(false);
    expect(java.autoGhost).toBe(false);
    expect(java.layout).toEqual({ corner: "br", width: 640, height: 360, opacity: 0.6 });
  });

  it("drops malformed user games and bad layouts", () => {
    const games = normalizeGames([
      { id: "user-1", name: "Terraria", exe: "Terraria.exe", enabled: true, autoGhost: true, layout: { corner: "xx" } },
      { id: "user-2", name: "No exe", exe: "  " },
      "junk",
    ]);
    expect(games.map((g) => g.id)).toEqual([...BUILTIN_GAMES.map((g) => g.id), "user-1"]);
    expect(games.find((g) => g.id === "user-1")!.layout).toBeUndefined();
  });

  it("flags a duplicate bare exe rule case-insensitively", () => {
    const games = normalizeGames(undefined);
    expect(gameExeTaken(games, "C:\\Games\\minecraft.windows.exe")).toBe(true);
    expect(gameExeTaken(games, "javaw.exe")).toBe(false);
  });

  it("keeps a https pinned resource on built-ins and user games", () => {
    const pin = { url: "https://wiki.example/guide", name: "Wiki" };
    const games = normalizeGames([
      { id: "minecraft-java", pinnedResource: pin },
      {
        id: "user-1",
        name: "Terraria",
        exe: "Terraria.exe",
        pinnedResource: { url: "https://terraria.wiki.gg/", name: "  Terraria Wiki  " },
      },
    ]);
    expect(games.find((g) => g.id === "minecraft-java")!.pinnedResource).toEqual(pin);
    expect(games.find((g) => g.id === "user-1")!.pinnedResource).toEqual({
      url: "https://terraria.wiki.gg/",
      name: "Terraria Wiki",
    });
  });

  it("drops a non-https pinned resource", () => {
    const games = normalizeGames([
      {
        id: "minecraft-bedrock",
        pinnedResource: { url: "http://insecure.example/map", name: "Map" },
      },
      {
        id: "user-1",
        name: "Hades",
        exe: "Hades.exe",
        pinnedResource: { url: "ftp://files.example/tool", name: "Tool" },
      },
    ]);
    expect(games.find((g) => g.id === "minecraft-bedrock")!.pinnedResource).toBeUndefined();
    expect(games.find((g) => g.id === "user-1")!.pinnedResource).toBeUndefined();
  });

  it("keeps and clamps glanceLayout on built-ins and user games", () => {
    const games = normalizeGames([
      {
        id: "minecraft-java",
        glanceLayout: { corner: "tr", width: 420, height: 640, opacity: 0.7, x: 12, y: 8 },
      },
      {
        id: "user-1",
        name: "Terraria",
        exe: "Terraria.exe",
        glanceLayout: { corner: "bl", width: 80, height: 5000, opacity: 2 },
      },
      {
        id: "user-2",
        name: "Bad",
        exe: "Bad.exe",
        glanceLayout: { corner: "nope", width: 420, height: 640, opacity: 1 },
      },
    ]);
    expect(games.find((g) => g.id === "minecraft-java")!.glanceLayout).toEqual({
      corner: "tr",
      width: 420,
      height: 640,
      opacity: 0.7,
      x: 12,
      y: 8,
    });
    expect(games.find((g) => g.id === "user-1")!.glanceLayout).toEqual({
      corner: "bl",
      width: 200,
      height: 2400,
      opacity: 1,
    });
    expect(games.find((g) => g.id === "user-2")!.glanceLayout).toBeUndefined();
  });
});

describe("autoGhostReducer", () => {
  const focus = (gameId: string | null, canAutoGhost = true, leavingAutoGhost = true) =>
    ({ type: "focus", gameId, canAutoGhost, leavingAutoGhost }) as const;

  function run(events: Parameters<typeof autoGhostReducer>[1][]) {
    let state: AutoGhostState = INITIAL_AUTO_GHOST;
    const actions: (string | null)[] = [];
    for (const e of events) {
      const r = autoGhostReducer(state, e);
      state = r.state;
      actions.push(r.action);
    }
    return { state, actions };
  }

  it("turns ghost on when a game takes focus and off when it leaves", () => {
    expect(run([focus("mc"), focus(null)]).actions).toEqual(["on", "off"]);
  });

  it("does nothing when the mini player cannot ghost or the game opted out", () => {
    expect(run([focus("mc", false), focus(null, true, false)]).actions).toEqual([null, null]);
  });

  it("repeat pings for the same focus do not re-fire", () => {
    expect(run([focus("mc"), focus("mc")]).actions).toEqual(["on", null]);
  });

  it("a manual toggle holds until focus changes", () => {
    const { actions, state } = run([
      focus("mc"),
      { type: "manual" },
      { type: "eligible", canAutoGhost: true },
      focus("mc"),
    ]);
    expect(actions).toEqual(["on", null, null, null]);
    expect(state.overridden).toBe(true);
  });

  it("the override clears once the game loses and regains focus", () => {
    expect(run([focus("mc"), { type: "manual" }, focus(null), focus("mc")]).actions).toEqual([
      "on",
      null,
      "off",
      "on",
    ]);
  });

  it("turns on when playback becomes ghostable while the game keeps focus", () => {
    expect(run([focus("mc", false), { type: "eligible", canAutoGhost: true }]).actions).toEqual([
      null,
      "on",
    ]);
  });

  it("manual toggles outside a game are ignored", () => {
    const { state } = run([{ type: "manual" }]);
    expect(state).toEqual(INITIAL_AUTO_GHOST);
  });

  it("switching straight between games re-evaluates the new game", () => {
    expect(run([focus("a"), focus("b", false)]).actions).toEqual(["on", "off"]);
    expect(run([focus("a"), focus("b")]).actions).toEqual(["on", "on"]);
  });
});

describe("game match fields", () => {
  it("gives the Bedrock built-in a package family", () => {
    const bedrock = normalizeGames(undefined).find((g) => g.id === "minecraft-bedrock")!;
    expect(bedrock.packageFamily).toBe("Microsoft.MinecraftUWP_8wekyb3d8bbwe");
  });

  it("keeps install folders and package family on user games, dropping junk", () => {
    const games = normalizeGames([
      {
        id: "user-1",
        name: "Palworld",
        exe: "Palworld.exe",
        folders: ["D:\Steam\steamapps\common\Palworld", "", 5, "D:\Steam\steamapps\common\Palworld"],
        packageFamily: "  Pocketpair.Palworld_abc  ",
      },
      { id: "user-2", name: "Hades", exe: "Hades.exe", folders: [] },
    ]);
    const palworld = games.find((g) => g.id === "user-1")!;
    expect(palworld.folders).toEqual(["D:\Steam\steamapps\common\Palworld"]);
    expect(palworld.packageFamily).toBe("Pocketpair.Palworld_abc");
    expect(games.find((g) => g.id === "user-2")!.folders).toBeUndefined();
  });
});

describe("draftMatchesGame", () => {
  const game = { id: "g", name: "Grim Dawn", exe: "Grim Dawn.exe", steamAppId: 219990, enabled: true, autoGhost: true };
  it("matches by Steam app before name", () => {
    expect(draftMatchesGame({ name: "anything", steamAppId: 219990 }, game)).toBe(true);
    expect(draftMatchesGame({ name: "Grim Dawn", steamAppId: 1 }, game)).toBe(false);
  });
  it("falls back to the squashed name", () => {
    expect(draftMatchesGame({ name: "grim  dawn" }, game)).toBe(true);
    expect(draftMatchesGame({ name: "" }, { ...game, name: "" })).toBe(false);
  });
});
