// X11 helpers over xdotool and xwininfo. RuForge forces GDK_BACKEND=x11, so every window is an X window.
import { execFileSync } from 'node:child_process';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function run(display, cmd, args) {
  return execFileSync(cmd, args, { encoding: 'utf8', env: { ...process.env, DISPLAY: display }, stdio: ['ignore', 'pipe', 'ignore'] });
}

export function hasTool(cmd) {
  try {
    execFileSync('sh', ['-c', `command -v ${cmd}`], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** Absolute client rect of one X window, plus whether it is on screen. */
export function windowRect(display, xid) {
  let out;
  try {
    out = run(display, 'xwininfo', ['-id', String(xid)]);
  } catch {
    return null;
  }
  const num = (label) => Number(new RegExp(`${label}:\\s+(-?\\d+)`).exec(out)?.[1]);
  return {
    xid: Number(xid),
    name: /xwininfo: Window id: \S+ "(.*)"/.exec(out)?.[1] ?? '',
    x: num('Absolute upper-left X'),
    y: num('Absolute upper-left Y'),
    width: num('Width'),
    height: num('Height'),
    viewable: /Map State: IsViewable/.test(out),
  };
}

/** Every X window the process owns, by _NET_WM_PID. */
export function processWindows(display, pid) {
  let ids = [];
  try {
    ids = run(display, 'xdotool', ['search', '--pid', String(pid)]).trim().split('\n').filter(Boolean);
  } catch {
    return [];
  }
  return ids.map((id) => windowRect(display, id)).filter(Boolean);
}

/** Main is the largest mapped window called RuForge; surfaces and overlays have their own titles or sizes. */
export function mainWindow(display, pid) {
  const shown = processWindows(display, pid).filter((w) => w.viewable && w.name === 'RuForge');
  return shown.sort((a, b) => b.width * b.height - a.width * a.height)[0] ?? null;
}

export async function waitForWindow(display, pid, name, ms) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const w = processWindows(display, pid).find((x) => x.viewable && x.name === name);
    if (w) return w;
    await sleep(250);
  }
  return null;
}

/** Mapped top-level windows of other processes (portal dialogs, prompts), skipping tiny helper windows. */
export function foreignWindows(display, pid) {
  const own = new Set(processWindows(display, pid).map((w) => w.xid));
  const ids = [...run(display, 'xwininfo', ['-root', '-children']).matchAll(/^\s+(0x[0-9a-f]+)\s/gm)].map((m) => Number(m[1]));
  return ids
    .filter((id) => !own.has(id))
    .map((id) => windowRect(display, id))
    .filter((w) => w?.viewable && w.width > 40 && w.height > 40);
}

export function screenSize(display) {
  const [w, h] = run(display, 'xdotool', ['getdisplaygeometry']).trim().split(/\s+/).map(Number);
  return { width: w, height: h };
}

export const center = (r) => ({ x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) });

export const inside = (inner, outer, slack = 2) =>
  inner.x >= outer.x - slack &&
  inner.y >= outer.y - slack &&
  inner.x + inner.width <= outer.x + outer.width + slack &&
  inner.y + inner.height <= outer.y + outer.height + slack;

/** Real XTEST pointer input, so GTK sees a genuine XDND drag and not a synthetic DOM event. */
export function pointer(display) {
  const xdo = (...args) => run(display, 'xdotool', args.map(String));
  return {
    move: (p) => xdo('mousemove', p.x, p.y),
    down: () => xdo('mousedown', 1),
    up: () => xdo('mouseup', 1),
    /** Many small moves: GTK only starts and tracks a drag from motion events. */
    async glide(points, stepMs = 120) {
      for (const p of points) {
        xdo('mousemove', p.x, p.y);
        await sleep(stepMs);
      }
    },
  };
}

/** Straight line from a to b in n steps, endpoints included. */
export function path(a, b, n = 8) {
  return Array.from({ length: n + 1 }, (_, i) => ({ x: Math.round(a.x + ((b.x - a.x) * i) / n), y: Math.round(a.y + ((b.y - a.y) * i) / n) }));
}
