import { invoke } from "@tauri-apps/api/core";

/**
 * Dev builds copy each webview's console into the app's log folder (`dev_console_write`), so
 * agents can read the maintainer's window with `scripts/dev/dev-logs.mjs` while its CDP port, the
 * only other way in, stays closed.
 */

type Level = "error" | "warn" | "info" | "log" | "debug";
type Line = { level: Level; text: string };

const MIRRORED: Level[] = ["error", "warn", "info", "log"];
const MAX_TEXT = 8000;
const MAX_QUEUE = 400;
const FLUSH_MS = 300;
const INSTALLED = Symbol.for("ruforge.devConsoleMirror");

let queue: Line[] = [];
let dropped = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

/** Stops serializing once the budget is spent, so logging a whole library stays cheap. */
function boundedJson(value: object): string {
  let budget = MAX_TEXT;
  try {
    const out = JSON.stringify(value, (_key, v: unknown) => {
      if (budget <= 0) return undefined;
      budget -= typeof v === "string" ? v.length : 8;
      return v;
    });
    return out ?? Object.prototype.toString.call(value);
  } catch {
    return Object.prototype.toString.call(value);
  }
}

function describeConsoleArg(value: unknown): string {
  if (typeof value === "string") return value;
  if (value instanceof Error) return value.stack ?? `${value.name}: ${value.message}`;
  if (typeof value === "object" && value !== null) return boundedJson(value);
  return String(value);
}

/** `%c` styling arrives as extra css arguments; drop both so the log reads as plain text. */
function formatConsoleArgs(args: unknown[]): string {
  const [first, ...rest] = args;
  if (typeof first === "string" && first.includes("%c")) {
    const parts = first.split("%c");
    return [parts.join(""), ...rest.slice(parts.length - 1)].map(describeConsoleArg).join(" ");
  }
  return args.map(describeConsoleArg).join(" ");
}

function flush(): void {
  timer = null;
  const lines = queue;
  queue = [];
  if (dropped) {
    lines.push({ level: "warn", text: `console mirror dropped ${dropped} line(s) past its queue cap` });
    dropped = 0;
  }
  // A failed write must not log: the mirror would feed on its own error.
  invoke("dev_console_write", { lines }).catch(() => undefined);
}

function push(level: Level, text: string): void {
  if (queue.length >= MAX_QUEUE) dropped += 1;
  else queue.push({ level, text: text.slice(0, MAX_TEXT) });
  timer ??= setTimeout(flush, FLUSH_MS);
}

export function installDevConsoleMirror(): void {
  const host = globalThis as Record<symbol, unknown>;
  if (!import.meta.env.DEV || host[INSTALLED]) return;
  host[INSTALLED] = true;
  for (const level of MIRRORED) {
    const original = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      original(...args);
      push(level, formatConsoleArgs(args));
    };
  }
  window.addEventListener("error", (e) => {
    const what = e.error instanceof Error ? describeConsoleArg(e.error) : e.message;
    push("error", `Uncaught ${what} (${e.filename}:${e.lineno}:${e.colno})`);
  });
  window.addEventListener("unhandledrejection", (e) => {
    push("error", `Unhandled rejection: ${describeConsoleArg(e.reason)}`);
  });
}
