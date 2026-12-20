export type {
  GameCorner,
  GameLayout,
  GlanceLayout,
  PinnedResource,
  GameRecord,
} from "@/lib/gamesSettings";
import type { GameCorner, GameLayout, GlanceLayout, PinnedResource, GameRecord } from "@/lib/gamesSettings";
import { pathBaseName } from "@/lib/pathKey";

export const BUILTIN_GAMES: readonly GameRecord[] = [
  {
    id: "minecraft-bedrock",
    name: "Minecraft Bedrock",
    exe: "Minecraft.Windows.exe",
    packageFamily: "Microsoft.MinecraftUWP_8wekyb3d8bbwe",
    enabled: true,
    autoGhost: true,
  },
  {
    id: "minecraft-java",
    name: "Minecraft Java",
    exe: "javaw.exe",
    titlePattern: "^Minecraft",
    enabled: true,
    autoGhost: true,
  },
];

export function isBuiltinGame(id: string): boolean {
  return BUILTIN_GAMES.some((g) => g.id === id);
}

const CORNERS: readonly GameCorner[] = ["tl", "tr", "bl", "br"];

/** Empty pings; the state and layout records travel through the private mailbox. */
export const GAME_STATE_EVENT = "game-state-changed";
export const GAME_LAYOUT_SAVE_EVENT = "game-layout-save";
export const GAME_GLANCE_LAYOUT_SAVE_EVENT = "game-glance-layout-save";

const LAYOUT_SIZE_MIN = 200;
const LAYOUT_SIZE_MAX = 2400;

export function normalizeLayout(raw: unknown): GameLayout | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const r = raw as Partial<GameLayout>;
  if (!CORNERS.includes(r.corner as GameCorner)) return undefined;
  const pos = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
  const width = num(r.width);
  const height = num(r.height);
  const opacity = num(r.opacity);
  if (width == null || height == null || opacity == null) return undefined;
  const x = pos(r.x);
  const y = pos(r.y);
  return {
    corner: r.corner as GameCorner,
    ...(x != null && y != null ? { x, y } : {}),
    width,
    height,
    opacity: Math.min(1, opacity),
  };
}

/** Like {@link normalizeLayout}, but clamps width/height into a pop-out-safe range. */
export function normalizeGlanceLayout(raw: unknown): GlanceLayout | undefined {
  const layout = normalizeLayout(raw);
  if (!layout) return undefined;
  return {
    ...layout,
    width: Math.min(LAYOUT_SIZE_MAX, Math.max(LAYOUT_SIZE_MIN, Math.round(layout.width))),
    height: Math.min(LAYOUT_SIZE_MAX, Math.max(LAYOUT_SIZE_MIN, Math.round(layout.height))),
    opacity: Math.min(1, Math.max(0.4, layout.opacity)),
  };
}

export function normalizeFolders(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const folders = [...new Set(raw.filter((f): f is string => typeof f === "string" && f.trim().length > 0))];
  return folders.length ? folders : undefined;
}

/** Drop anything that is not a named https resource so stored pins cannot open insecure URLs. */
export function normalizePinnedResource(raw: unknown): PinnedResource | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const r = raw as Partial<PinnedResource>;
  if (typeof r.url !== "string" || !r.url.startsWith("https://")) return undefined;
  if (typeof r.name !== "string") return undefined;
  return { url: r.url, name: r.name.trim() || r.url };
}

/** Built-ins always come back (only their toggles and layout persist); user games keep their order after them. */
export function normalizeGames(raw: unknown): GameRecord[] {
  const saved = Array.isArray(raw) ? raw : [];
  const byId = new Map<string, Partial<GameRecord>>();
  for (const item of saved) {
    if (typeof item === "object" && item !== null && typeof (item as GameRecord).id === "string") {
      byId.set((item as GameRecord).id, item as Partial<GameRecord>);
    }
  }
  const builtins = BUILTIN_GAMES.map((b) => {
    const s = byId.get(b.id);
    return {
      ...b,
      enabled: s?.enabled !== false,
      autoGhost: s?.autoGhost !== false,
      folders: normalizeFolders(s?.folders),
      layout: normalizeLayout(s?.layout),
      pinnedResource: normalizePinnedResource(s?.pinnedResource),
      glanceLayout: normalizeGlanceLayout(s?.glanceLayout),
    };
  });
  const user = [...byId.values()].map(normalizeUserGame).filter((g): g is GameRecord => g !== null);
  return [...builtins, ...user];
}

function stringMatching(v: unknown, re: RegExp): string | undefined {
  return typeof v === "string" && re.test(v) ? v : undefined;
}

function nonBlank(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v : undefined;
}

function normalizeUserGame(s: Partial<GameRecord>): GameRecord | null {
  if (!s.id || isBuiltinGame(s.id)) return null;
  if (typeof s.name !== "string" || typeof s.exe !== "string" || !s.exe.trim()) return null;
  const appId = s.steamAppId;
  return {
    id: s.id,
    name: s.name.trim() || s.exe,
    exe: s.exe.trim(),
    titlePattern: nonBlank(s.titlePattern),
    steamAppId: typeof appId === "number" && Number.isSafeInteger(appId) && appId > 0 ? appId : undefined,
    xboxProductId: stringMatching(s.xboxProductId, /^[A-Z0-9]{12}$/),
    folders: normalizeFolders(s.folders),
    packageFamily: nonBlank(s.packageFamily)?.trim(),
    installKey: stringMatching(s.installKey, /^(steam|epic|gog):./),
    enabled: s.enabled !== false,
    autoGhost: s.autoGhost !== false,
    layout: normalizeLayout(s.layout),
    pinnedResource: normalizePinnedResource(s.pinnedResource),
    glanceLayout: normalizeGlanceLayout(s.glanceLayout),
  };
}

/** Lowercase letters and digits only, so "Half-Life 2" and "HalfLife2" compare equal. */
export function squashName(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** The saved game a store search hit already is: same store id, else the same name. */
export function draftMatchesGame(
  draft: { name: string; steamAppId?: number; xboxProductId?: string },
  game: GameRecord,
): boolean {
  if (draft.steamAppId != null && game.steamAppId != null) return draft.steamAppId === game.steamAppId;
  if (draft.xboxProductId && game.xboxProductId) return draft.xboxProductId === game.xboxProductId;
  const name = squashName(draft.name);
  return name !== "" && squashName(game.name) === name;
}

export function exeFileName(path: string): string {
  return pathBaseName(path);
}

/** A bare exe rule for `exe` already exists, so adding it again would never match anything new. */
export function gameExeTaken(games: readonly GameRecord[], exe: string): boolean {
  const name = exeFileName(exe).toLowerCase();
  return games.some((g) => !g.titlePattern && exeFileName(g.exe).toLowerCase() === name);
}

export type Rect = { x: number; y: number; width: number; height: number };

/** Corner and logical size used when auto-ghost has no saved layout for the game. */
export const DEFAULT_AUTO_GHOST_LAYOUT: Pick<GameLayout, "corner" | "width" | "height"> = {
  corner: "br",
  width: 480,
  height: 270,
};

/** Default placement when a game has no saved glance pop-out layout. */
export const DEFAULT_GLANCE_POPOUT_LAYOUT: GlanceLayout = {
  corner: "tr",
  width: 420,
  height: 640,
  opacity: 1,
};

type MonitorLike = {
  position: { x: number; y: number };
  size: { width: number; height: number };
};

export type PickTargetMonitorBranch =
  | "matched-center"
  | "matched-exact-position"
  | "fallback-no-game-monitor"
  | "fallback-no-match";

/**
 * Pick the Tauri monitor that owns `gameMonitor`. Prefer the monitor whose rect contains the
 * game monitor's center (Rust and Tauri both use physical px in the virtual-desktop space, but
 * top-left equality can still miss). Then exact top-left, then `fallback`.
 */
export function pickTargetMonitor<T extends MonitorLike>(
  monitors: readonly T[],
  gameMonitor: Rect | null,
  fallback: T | null,
): { target: T | null; branch: PickTargetMonitorBranch } {
  if (!gameMonitor) {
    return { target: fallback, branch: "fallback-no-game-monitor" };
  }
  const cx = gameMonitor.x + gameMonitor.width / 2;
  const cy = gameMonitor.y + gameMonitor.height / 2;
  const byCenter = monitors.find((m) => {
    const { x, y } = m.position;
    const { width, height } = m.size;
    return cx >= x && cx < x + width && cy >= y && cy < y + height;
  });
  if (byCenter) return { target: byCenter, branch: "matched-center" };
  const byExact = monitors.find(
    (m) => m.position.x === gameMonitor.x && m.position.y === gameMonitor.y,
  );
  if (byExact) return { target: byExact, branch: "matched-exact-position" };
  return { target: fallback, branch: "fallback-no-match" };
}

/** Nearest monitor corner to the window's center. */
export function nearestCorner(win: Rect, monitor: Rect): GameCorner {
  const cx = win.x + win.width / 2;
  const cy = win.y + win.height / 2;
  const left = cx < monitor.x + monitor.width / 2;
  const top = cy < monitor.y + monitor.height / 2;
  return `${top ? "t" : "b"}${left ? "l" : "r"}` as GameCorner;
}

export const GAME_LAYOUT_MARGIN = 16;

/**
 * Physical window bounds for `layout` on `monitor` (physical px). The window is clamped to the
 * monitor so a layout saved on a bigger screen still fits. Free `x`/`y` win over `corner`.
 */
export function layoutWindowRect(
  layout: Pick<GameLayout, "corner" | "width" | "height" | "x" | "y">,
  monitor: Rect,
  scale: number,
): Rect {
  const margin = Math.round(GAME_LAYOUT_MARGIN * scale);
  const maxW = Math.max(1, monitor.width - margin * 2);
  const maxH = Math.max(1, monitor.height - margin * 2);
  const width = Math.min(maxW, Math.round(layout.width * scale));
  const height = Math.min(maxH, Math.round(layout.height * scale));
  if (typeof layout.x === "number" && typeof layout.y === "number") {
    const x = Math.min(
      Math.max(monitor.x + margin, monitor.x + Math.round(layout.x * scale)),
      monitor.x + monitor.width - margin - width,
    );
    const y = Math.min(
      Math.max(monitor.y + margin, monitor.y + Math.round(layout.y * scale)),
      monitor.y + monitor.height - margin - height,
    );
    return { x, y, width, height };
  }
  const left = layout.corner === "tl" || layout.corner === "bl";
  const top = layout.corner === "tl" || layout.corner === "tr";
  return {
    x: left ? monitor.x + margin : monitor.x + monitor.width - margin - width,
    y: top ? monitor.y + margin : monitor.y + monitor.height - margin - height,
    width,
    height,
  };
}

/** Canonical logical monitor used by the on-screen layout editor when a real one is unavailable. */
export const LAYOUT_EDITOR_MONITOR = { width: 1920, height: 1080 };

/**
 * Mini preview rect inside an editor stage that maps `monitorLogical` onto `stage` pixels.
 * Same placement math as auto-ghost, scaled to the stage.
 */
export function layoutPreviewRect(
  layout: Pick<GameLayout, "corner" | "width" | "height" | "x" | "y">,
  stage: { width: number; height: number },
  monitorLogical: { width: number; height: number } = LAYOUT_EDITOR_MONITOR,
): Rect {
  const placed = layoutWindowRect(
    layout,
    { x: 0, y: 0, width: monitorLogical.width, height: monitorLogical.height },
    1,
  );
  const sx = stage.width / monitorLogical.width;
  const sy = stage.height / monitorLogical.height;
  return {
    x: placed.x * sx,
    y: placed.y * sy,
    width: Math.max(1, placed.width * sx),
    height: Math.max(1, placed.height * sy),
  };
}

export const LAYOUT_EDITOR_MIN_WIDTH = 280;
export const LAYOUT_EDITOR_MIN_HEIGHT = 158;

/** Keep a free-drag / resize preview inside the stage. */
export function clampPreviewRect(
  box: Rect,
  stage: { width: number; height: number },
  minW = LAYOUT_EDITOR_MIN_WIDTH,
  minH = LAYOUT_EDITOR_MIN_HEIGHT,
): Rect {
  const width = Math.min(Math.max(minW, box.width), stage.width);
  const height = Math.min(Math.max(minH, box.height), stage.height);
  return {
    x: Math.min(Math.max(0, box.x), Math.max(0, stage.width - width)),
    y: Math.min(Math.max(0, box.y), Math.max(0, stage.height - height)),
    width,
    height,
  };
}

/** Stage box → logical layout fields for save / auto-ghost. */
export function layoutFromPreviewRect(
  box: Rect,
  stage: { width: number; height: number },
  monitorLogical: { width: number; height: number },
  opacity: number,
): GameLayout {
  const sx = monitorLogical.width / Math.max(1, stage.width);
  const sy = monitorLogical.height / Math.max(1, stage.height);
  const logical: Rect = {
    x: box.x * sx,
    y: box.y * sy,
    width: box.width * sx,
    height: box.height * sy,
  };
  return {
    corner: nearestCorner(logical, {
      x: 0,
      y: 0,
      width: monitorLogical.width,
      height: monitorLogical.height,
    }),
    x: Math.round(logical.x),
    y: Math.round(logical.y),
    width: Math.round(logical.width),
    height: Math.round(logical.height),
    opacity,
  };
}

/** What Rust publishes in the `game-state` mailbox slot. */
export type GameState = {
  gameId: string | null;
  focused: boolean;
  exclusiveFullscreen: boolean;
  session: number;
  monitor: Rect | null;
  /** A RuForge window is in front; the other fields keep their last values. */
  ownForeground: boolean;
};

export const EMPTY_GAME_STATE: GameState = {
  gameId: null,
  focused: false,
  exclusiveFullscreen: false,
  session: 0,
  monitor: null,
  ownForeground: false,
};

export type AutoGhostState = {
  /** Game that has focus right now, or null. */
  focusedGameId: string | null;
  /** Set when the user toggled ghost by hand during the current focus stretch. */
  overridden: boolean;
};

export const INITIAL_AUTO_GHOST: AutoGhostState = { focusedGameId: null, overridden: false };

export type AutoGhostEvent =
  | {
      type: "focus";
      /** Focused game, or null when focus is anywhere else. */
      gameId: string | null;
      /** The game that just took focus has auto-ghost on and the mini player can ghost. */
      canAutoGhost: boolean;
      /** The game that just lost focus has auto-ghost on. */
      leavingAutoGhost: boolean;
    }
  | { type: "manual" }
  /**
   * The mini player became able to ghost, or the user came back from a RuForge window, while a
   * game kept focus. RuForge's own windows do not count as leaving the game, so starting a video
   * in the mini and clicking back into the game arrives here instead of as a focus change.
   */
  | { type: "eligible"; canAutoGhost: boolean };

export type AutoGhostAction = "on" | "off" | null;

/**
 * Auto-ghost acts on focus changes, so a manual toggle holds until focus moves again.
 * Leaving a game turns ghost off even after a manual override: the override lasts one focus stretch.
 */
export function autoGhostReducer(
  state: AutoGhostState,
  event: AutoGhostEvent,
): { state: AutoGhostState; action: AutoGhostAction } {
  if (event.type === "manual") {
    if (state.focusedGameId == null) return { state, action: null };
    return { state: { ...state, overridden: true }, action: null };
  }
  if (event.type === "eligible") {
    const on = event.canAutoGhost && state.focusedGameId != null && !state.overridden;
    return { state, action: on ? "on" : null };
  }
  if (event.gameId === state.focusedGameId) return { state, action: null };
  const next: AutoGhostState = { focusedGameId: event.gameId, overridden: false };
  if (event.gameId != null && event.canAutoGhost) return { state: next, action: "on" };
  const left = state.focusedGameId != null && event.leavingAutoGhost;
  return { state: next, action: left ? "off" : null };
}
