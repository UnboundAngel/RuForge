// CLI parsing and help text for record.mjs.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { commandName, failWith, nestedEnv } from '../../agent-hint.mjs';
import { AGENT_CDP_PORT } from '../agent-app/profile.mjs';
import { STEP_KINDS } from './steps.mjs';

const here = dirname(fileURLToPath(import.meta.url));

export const HELP = `Record a demo clip of the hidden agent app (CDP screencast -> constant-fps mp4).
The agent app starts on its own if it is down. Your dev window cannot be driven; read its logs
with node scripts/dev/dev-logs.mjs.

usage: node scripts/dev/record.mjs <name> [options] [steps...]

Steps (run in order, repeatable):
  --move <css|x,y>        glide the mouse; the app's Recording mode draws the cursor (real mouse, so hover fires)
  --hover <css>           same as --move to an element
  --click <css|x,y>       move, then press/release with a ring
  --drag <css>-><css>     press, glide, release (reorder demos)
  --type <text>           type with a human delay
  --key <k>               Playwright key, e.g. Escape, Control+K
  --scroll <css>:<dy>[:ms]  real wheel notches over <css>; Recording mode eases them
  --scroll-to <css>       wheel until <css> is centered in its scroller
  --wait <ms>  --wait-for <css>  --eval <js>
  --mark <name>           timestamp into <name>.marks.json
  --script <file.json>    array of {"step": "click", "arg": ".x"}; see record/examples/

Options:
  --out <dir>             default .screenshots (gitignored); e.g. src/assets/whats-new
  --fps <n>               default 60
  --scale <f> | --width <px>   output size (even-rounded)
  --crf <n>               default 20
  --lead <ms> (400)  --tail <ms> (600)
  --trim-start <mark>  --trim-end <mark>
  --poster-mark <mark>    poster frame (default: first frame)
  --cursor-start x,y      show the cursor there from the start (else hidden until first move)
  --no-cursor             do not enable the app's Recording mode (no fake cursor, no eased wheel)
  --ffmpeg <path>         else FFMPEG env, PATH, the app's downloaded ffmpeg
  --keep-frames           keep the temp jpeg folder
  --page <substr>         as in shot.mjs: a webview other than the main window

Writes <name>.mp4, <name>-poster.webp, <name>.marks.json.`;

const STEP = new Set(STEP_KINDS.map((k) => `--${k}`));
const VALUE = new Set([
  ...STEP, '--out', '--fps', '--scale', '--width', '--crf', '--lead', '--tail', '--trim-start', '--trim-end',
  '--poster-mark', '--cursor-start', '--ffmpeg', '--page', '--port',
]);

const AGENT_DOWN_HINT =
  'The hidden agent app did not come up; run `node scripts/dev/agent-app.mjs start` to see why, fix that, then rerun.';
const AGENT_URL = `http://127.0.0.1:${AGENT_CDP_PORT}`;
const connect = () => chromium.connectOverCDP(AGENT_URL, { timeout: 5000 }).catch(() => null);

/**
 * Shared by shot.mjs, record.mjs and weekly-clip. Only the hidden agent copy exists to drive: the
 * maintainer's window never opens CDP (the debug binary strips the port), so there is no port to
 * pick. A down agent app is started here, so no caller has to remember to.
 */
export async function connectAgentApp() {
  const up = await connect();
  if (up) return up;
  console.error('[agent-app] not running; starting it (first start takes about a minute)');
  const run = spawnSync(process.execPath, [join(here, '..', 'agent-app.mjs'), 'start', '--json'], {
    encoding: 'utf8',
    env: nestedEnv(),
    timeout: 240_000,
  });
  const browser = run.status === 0 ? await connect() : null;
  if (browser) return browser;
  const why = /"message":\s*"([^"]*)"/.exec(run.stdout ?? '')?.[1] ?? (run.stderr || 'no output').trim().split('\n')[0];
  return fail(`RuForge agent app not reachable on ${AGENT_URL}: ${why}`, AGENT_DOWN_HINT);
}

/** `--port` and `--agent` are left over from when the maintainer's window was drivable. */
export function connectApp(opts) {
  if (opts.port && Number(opts.port) !== AGENT_CDP_PORT) {
    fail(
      `Port ${opts.port} is not the agent app. The dev window cannot be driven; it only exposes its logs.`,
      'Nothing ran; drop --port to drive the hidden agent app, and read the dev window with `node scripts/dev/dev-logs.mjs`.',
    );
  }
  return connectAgentApp();
}

/** Shared by shot.mjs and record.mjs: the error, then a hint that defaults to naming what stopped the run. */
export function fail(msg, hint = `\`${commandName()}\` stopped (${msg.split('\n')[0]}) and wrote nothing; fix that and rerun.`) {
  failWith(msg, hint);
}

// The main window serves the Vite root with no rfWindow param; the Explorer webview shows external sites.
const SECONDARY = /explorer|island|music-mini|companion|rfWindow=/i;
const APP = /^(https?:\/\/(localhost|127\.0\.0\.1|tauri\.localhost)[:/]|tauri:)/i;

const windowLabel = (p) => p.evaluate(() => window.__TAURI_INTERNALS__?.metadata?.currentWindow?.label).catch(() => null);

/**
 * Shared by shot.mjs and record.mjs. The miniplayer also loads the bare Vite root, and CDP lists the
 * windows in no fixed order, so the main window is told apart by its Tauri label, not its url.
 */
export async function pickAppPage(pages, substr) {
  if (substr) return pages.find((p) => p.url().includes(substr));
  const roots = pages.filter((p) => APP.test(p.url()) && !SECONDARY.test(p.url()));
  for (const p of roots) if ((await windowLabel(p)) === 'main') return p;
  return roots[0] ?? pages[0];
}

export function parseArgs(argv) {
  const opts = { name: null, steps: [], flags: new Set() };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (VALUE.has(a)) {
      const v = argv[++i];
      if (v === undefined) fail(`${a} needs a value`);
      if (STEP.has(a)) opts.steps.push([a.slice(2), v]);
      else opts[a.slice(2)] = v;
    } else if (a.startsWith('--')) opts.flags.add(a);
    else if (!opts.name) opts.name = a;
    else fail(`unexpected argument ${a}`);
  }
  return opts;
}
