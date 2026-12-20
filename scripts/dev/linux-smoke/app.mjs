// Launches the debug binary as a second, isolated RuForge: its own HOME (fresh profile), its own
// session bus (so single-instance does not hand off to a RuForge already running) and, by default,
// its own Xvfb display (so xdotool never moves Angel's real mouse).
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { connectPage, listTargets } from './inspector.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function startXvfb(size) {
  for (let n = 90; n < 140; n++) {
    if (existsSync(`/tmp/.X11-unix/X${n}`) || existsSync(`/tmp/.X${n}-lock`)) continue;
    const proc = spawn('Xvfb', [`:${n}`, '-screen', '0', `${size}x24`, '-nolisten', 'tcp'], { stdio: 'ignore', detached: true });
    for (let i = 0; i < 50 && !existsSync(`/tmp/.X11-unix/X${n}`); i++) await sleep(100);
    if (existsSync(`/tmp/.X11-unix/X${n}`)) return { display: `:${n}`, proc };
    proc.kill();
  }
  throw new Error('no free X display between :90 and :139 for Xvfb');
}

function childPid(parent, comm) {
  try {
    const out = execFileSync('ps', ['-o', 'pid=,comm=', '--ppid', String(parent)], { encoding: 'utf8' });
    for (const line of out.trim().split('\n')) {
      const [pid, name] = line.trim().split(/\s+/);
      if (name?.startsWith(comm)) return Number(pid);
    }
  } catch {
    // no children yet
  }
  return null;
}

export function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** Main is told apart by its Tauri label, like pickAppPage in record/args.mjs. */
async function findMain(server, appOrigin) {
  for (const t of await listTargets(server)) {
    if (!t.url.startsWith(appOrigin) || /rfWindow=/.test(t.url)) continue;
    let page;
    try {
      page = await connectPage(server, t.path, 3000);
      const label = await page.evaluate('window.__TAURI_INTERNALS__?.metadata?.currentWindow?.label ?? null');
      if (label === 'main') return { page, target: t };
    } catch {
      // the page is still loading; try the next poll
    }
    page?.close();
  }
  return null;
}

/**
 * Starts the app and resolves once main's page answers. `stop()` kills the whole session bus
 * group, Xvfb and the throwaway profile. The log keeps every line the app printed, for panics.
 */
export async function launchApp({ bin, cwd, useXvfb, display: given, size, keepProfile, appOrigin, startMs, extraEnv = {} }) {
  const profile = mkdtempSync(join(homedir(), '.cache', 'ruforge-smoke-'));
  const logPath = join(profile, 'app.log');
  mkdirSync(join(profile, '.config'), { recursive: true });
  const xvfb = useXvfb ? await startXvfb(size) : null;
  const display = xvfb?.display ?? given ?? process.env.DISPLAY;
  // The inspector runs any JS, and through Tauri invoke any command, for whoever connects: loopback
  // only, a random port, and it dies with the throwaway app. Browser pages can open loopback WebSockets
  // too, so keep runs short. No network namespace: the app must reach the dev server on 1430. Do not run
  // this on a shared multi-user host.
  const server = `127.0.0.1:${await freePort()}`;
  const env = {
    ...process.env,
    HOME: profile,
    XDG_CONFIG_HOME: join(profile, '.config'),
    XDG_DATA_HOME: join(profile, '.local', 'share'),
    XDG_CACHE_HOME: join(profile, '.cache'),
    XDG_STATE_HOME: join(profile, '.local', 'state'),
    DISPLAY: display,
    WEBKIT_INSPECTOR_HTTP_SERVER: server,
    RUST_BACKTRACE: '1',
    ...extraEnv,
  };
  delete env.WAYLAND_DISPLAY;
  const log = openSync(logPath, 'a');
  const proc = spawn('dbus-run-session', ['--', bin], { cwd, env, stdio: ['ignore', log, log], detached: true });
  const exit = { code: null, signal: null };
  proc.on('exit', (code, signal) => Object.assign(exit, { code, signal }));

  const app = {
    profile,
    logPath,
    display,
    server,
    exit,
    pid: null,
    page: null,
    log: () => (existsSync(logPath) ? readFileSync(logPath, 'utf8') : ''),
    running: () => exit.code === null && exit.signal === null && (app.pid == null || alive(app.pid)),
    async stop() {
      app.page?.close();
      try {
        process.kill(-proc.pid, 'SIGTERM');
      } catch {
        // already gone
      }
      for (let i = 0; i < 30 && app.pid && alive(app.pid); i++) await sleep(100);
      if (app.pid && alive(app.pid)) process.kill(app.pid, 'SIGKILL');
      if (xvfb) process.kill(-xvfb.proc.pid, 'SIGTERM');
      if (!keepProfile) rmSync(profile, { recursive: true, force: true });
    },
  };

  const deadline = Date.now() + startMs;
  while (Date.now() < deadline) {
    app.pid ??= childPid(proc.pid, 'ruforge');
    if (!app.running()) return app;
    const main = await findMain(server, appOrigin);
    if (main) {
      app.page = main.page;
      return app;
    }
    await sleep(500);
  }
  return app;
}
