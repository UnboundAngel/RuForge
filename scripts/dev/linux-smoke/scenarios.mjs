// The smoke scenarios. Each hit a real Linux bug that compile and unit tests missed; see AGENTS.md > Platforms and private data.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { listTargets } from './inspector.mjs';
import { animPerf } from './anim-perf.mjs';
import { runScript } from './steps.mjs';
import { center, foreignWindows, inside, mainWindow, path, pointer, screenSize, waitForWindow, windowRect } from './x11.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PANIC = /panicked at|thread '[^']*' panicked|fatal runtime error|SIGABRT|core dumped|Aborted/;

export function panicLines(log) {
  return log.split('\n').filter((l) => PANIC.test(l));
}

const STORE = `const { useRuforgeStore: S } = await import('/src/store/ruforgeStore.ts');`;

/** Through the app's own store module (Vite dev serves it at the same URL the app imported). */
async function setView(page, navMode, musicView) {
  await page.evaluate(`(async () => { ${STORE} if (S.getState().navMode !== '${navMode}') S.getState().setNavMode('${navMode}'); ${musicView ? `S.getState().setMusicView('${musicView}');` : ''} })()`);
  await sleep(1200);
}

const href = (page) => page.evaluate('location.href').catch((e) => `unreadable (${e.message})`);

/** Skips the first-run welcome and waits for the title bar bell. */
export async function settle(page, ms = 25000) {
  const deadline = Date.now() + ms;
  let quiet = 0;
  while (Date.now() < deadline) {
    const state = await page.evaluate(`(() => {
      const skip = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Skip setup' && b.getClientRects().length);
      if (skip) { skip.click(); return 'welcome'; }
      return document.querySelector('[data-tip-anchor=bell] button')?.getClientRects().length ? 'ready' : 'loading';
    })()`).catch(() => 'loading');
    quiet = state === 'ready' ? quiet + 1 : 0;
    if (quiet >= 3) return true;
    await sleep(700);
  }
  return false;
}

async function startup(ctx) {
  const { app } = ctx;
  if (!app.page) {
    const why = app.running() ? `main never answered on the inspector within ${ctx.startMs / 1000}s` : `the app exited (code ${app.exit.code}, signal ${app.exit.signal})`;
    return { ok: false, detail: why };
  }
  if (!(await settle(app.page))) return { ok: false, detail: 'main loaded but the title bar bell never showed (stuck on the welcome or a blank page)' };
  return { ok: true, detail: `main window up on ${ctx.origin}, welcome skipped, bell visible` };
}

/** WebKitGTK lists capture devices through the xdg Camera portal, which pops "Allow app to use the camera?". */
async function noPrompt(ctx) {
  const { app } = ctx;
  const asked = await app.page
    .evaluate(`(async () => {
      if (!navigator.mediaDevices?.enumerateDevices) return 'no mediaDevices';
      const r = await Promise.race([navigator.mediaDevices.enumerateDevices().then((d) => d.length + ' devices'), new Promise((res) => setTimeout(() => res('still waiting'), 3000))]);
      return 'enumerateDevices ' + r;
    })()`)
    .catch((e) => `unreadable (${e.message})`);
  await sleep(2500);
  const popups = foreignWindows(app.display, app.pid);
  const names = popups.map((w) => `"${w.name}" ${w.width}x${w.height}`).join(', ');
  return { ok: popups.length === 0, detail: `page asked for devices: ${asked}; ${popups.length ? `other windows on screen: ${names}` : 'no prompt or other window on screen'}` };
}

async function notifications(ctx) {
  const results = await runScript(ctx.app.page, ctx.stepFile('notifications-earlier.json'));
  const verdict = results.find((r) => r && typeof r === 'object');
  const c = verdict.again;
  return { ok: true, detail: `expanded ${verdict.expanded.scrollHeight}/${verdict.expanded.clientHeight}px, collapsed scrollTop ${c.scrollTop} scrollHeight ${c.scrollHeight} clientHeight ${c.clientHeight} content ${c.content}px` };
}

/** A real XDND drag from a GTK source window into `to`; resolves once the source saw the drag end. */
async function xdndDrop(ctx, uri, to) {
  const screen = screenSize(ctx.app.display);
  const src = spawn('python3', [ctx.dragSource, uri, String(screen.width - 220), String(screen.height - 140)], {
    env: { ...process.env, DISPLAY: ctx.app.display, GDK_BACKEND: 'x11' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  src.stdout.on('data', (d) => (out += d));
  try {
    for (let i = 0; i < 40 && !/ready (\d+)/.test(out); i++) await sleep(100);
    const xid = /ready (\d+)/.exec(out)?.[1];
    if (!xid) throw new Error('the GTK drag source window never mapped (is python3-gi installed?)');
    await sleep(300);
    const from = center(windowRect(ctx.app.display, xid));
    const mouse = pointer(ctx.app.display);
    mouse.move(from);
    await sleep(150);
    mouse.down();
    await mouse.glide(path(from, to, 10));
    await sleep(400);
    mouse.up();
    for (let i = 0; i < 30 && !out.includes('drag-end'); i++) await sleep(100);
  } finally {
    src.kill();
  }
}

const ARM_DROP = `(() => {
  window.__smokeDrop = [];
  if (!window.__smokeDropArmed) {
    window.__smokeDropArmed = true;
    for (const t of ['dragenter', 'drop']) window.addEventListener(t, () => window.__smokeDrop?.push(t), true);
  }
})()`;

async function dropInto(ctx, label, navMode) {
  const { app } = ctx;
  await setView(app.page, navMode);
  await app.page.evaluate(ARM_DROP);
  const file = join(app.profile, 'smoke drop #1.mp3');
  writeFileSync(file, 'not really audio');
  const main = mainWindow(app.display, app.pid);
  if (!main) return { ok: false, detail: `${label}: no main X window found` };
  await xdndDrop(ctx, `file://${encodeURI(file).replaceAll('#', '%23')}`, center(main));
  await sleep(1500);
  const at = await href(app.page);
  const events = await app.page.evaluate('[...new Set(window.__smokeDrop ?? [])]').catch(() => []);
  if (!at.startsWith(ctx.origin)) {
    await ctx.relaunch();
    return { ok: false, detail: `${label}: main navigated to ${at}` };
  }
  // A page that refuses the drag sees dragenter but no drop; WebKit's default action is then the navigation under test.
  if (!events.includes('dragenter')) return { ok: false, detail: `${label}: the drag never reached the page, so the check proved nothing` };
  return { ok: true, detail: `${label}: drag reached the page (${events.join(', ')}), main stayed on the app` };
}

async function fileDrop(ctx) {
  const parts = [await dropInto(ctx, 'Videos', 'default'), await dropInto(ctx, 'Music', 'music')];
  await setView(ctx.app.page, 'default');
  return { ok: parts.every((p) => p.ok), detail: parts.map((p) => p.detail).join('; ') };
}

function internalVault(profile) {
  const cfg = join(profile, '.local', 'share', 'com.attic.ruforge.dev', 'library-config.json');
  if (!existsSync(cfg)) return null;
  return JSON.parse(readFileSync(cfg, 'utf8')).config?.internalVault ?? null;
}

/** The path that aborted the app: before c7ac92ad Linux built the card window hidden and made it click-through. */
async function dragCard(ctx) {
  const { app } = ctx;
  await app.page.evaluate(`(async () => {
    const I = window.__TAURI_INTERNALS__;
    await I.invoke('warm_drag_card');
    await I.invoke('prepare_drag_card', { card: { title: 'Smoke song', subtitle: 'linux-smoke', cover: null, stack: [] } });
  })()`);
  await sleep(1500);
  const window = (await listTargets(app.server)).some((t) => t.url.includes('rfWindow=drag-card'));
  return `warm_drag_card and prepare_drag_card ran (${window ? 'card window built' : 'no card window; GTK carries the card as its drag icon'})`;
}

/** Press in main, start RuForge's own drag-out, leave the window and carry it back in, release. */
async function roundTrip(ctx) {
  const { app } = ctx;
  const vault = internalVault(app.profile);
  if (!vault) throw new Error('no internalVault in the profile library-config.json, so there is no library file to drag');
  mkdirSync(vault, { recursive: true });
  const song = join(vault, 'smoke-song.mp3');
  writeFileSync(song, 'not really audio');
  await setView(app.page, 'music');
  const main = mainWindow(app.display, app.pid);
  const screen = screenSize(app.display);
  const start = center(main);
  const out = { x: Math.min(screen.width - 5, main.x + main.width + 60), y: Math.min(screen.height - 5, main.y + main.height + 60) };
  const mouse = pointer(app.display);
  mouse.move(start);
  await sleep(150);
  mouse.down();
  const began = await app.page.evaluate(`(async () => {
    const m = await import('/src/lib/fileDragOut.ts');
    window.__smokeDragOut = m.startLibraryFileDrag([${JSON.stringify(song)}]).then(() => 'settled', (e) => 'failed: ' + e);
    return Promise.race([window.__smokeDragOut, new Promise((r) => setTimeout(() => r('in flight'), 1000))]);
  })()`);
  await mouse.glide([...path(start, out, 8), ...path(out, start, 8)]);
  await sleep(300);
  mouse.up();
  await sleep(1500);
  const settled = await app.page
    .evaluate(`Promise.race([window.__smokeDragOut, new Promise((r) => setTimeout(() => r('never settled'), 3000))])`)
    .catch(() => 'unreadable');
  const at = await href(app.page);
  if (!at.startsWith(ctx.origin)) {
    await ctx.relaunch();
    return `drag-out ${began} then ${settled}, but carrying it back in navigated main to ${at}`;
  }
  return `drag-out ${began} then ${settled}, carried back in, main stayed on the app`;
}

async function dragOut(ctx) {
  const card = await dragCard(ctx);
  if (!ctx.app.running()) return { ok: false, detail: `the process died building the drag card (signal ${ctx.app.exit.signal})` };
  const trip = await roundTrip(ctx);
  await setView(ctx.app.page, 'default');
  const ok = ctx.app.running() && trip.includes('stayed on the app') && !/failed|never settled/.test(trip);
  return { ok, detail: `${card}; ${trip}${ctx.app.running() ? '' : `; the process died (signal ${ctx.app.exit.signal})`}` };
}

// The element useMusicExploreWebviewSync measures; Rust keeps the surface window over it.
const HOST_RECT = `(() => {
  const host = document.querySelector('[data-native-surface="music-explore-view"]');
  const r = host?.getBoundingClientRect();
  return r && r.width > 0 ? { x: r.left, y: r.top, width: r.width, height: r.height, dpr: devicePixelRatio } : null;
})()`;
// insetExplorerBoundsForRoundedWindow trims the right edge by the window radius when not maximized.
const ROUNDED_INSET = 12;

async function sampleSurface(ctx, xid) {
  const surface = windowRect(ctx.app.display, xid);
  const main = mainWindow(ctx.app.display, ctx.app.pid);
  const host = await ctx.app.page.evaluate(HOST_RECT);
  const px = (v) => Math.round(v * (host?.dpr ?? 1));
  const want = host && main && { x: main.x + px(host.x), y: main.y + px(host.y), width: px(host.width), height: px(host.height) };
  const off = want && Math.max(Math.abs(surface.x - want.x), Math.abs(surface.y - want.y), Math.abs(surface.height - want.height), Math.min(Math.abs(surface.width - want.width), Math.abs(surface.width - want.width + px(ROUNDED_INSET))));
  const ok = Boolean(main && inside(surface, main) && want && off <= 3);
  const where = `surface ${surface.width}x${surface.height}+${surface.x}+${surface.y} in main ${main?.width}x${main?.height}+${main?.x}+${main?.y}`;
  return { ok, text: `${where}${want ? `, ${off}px from its host element` : ', no host element on the page'}` };
}

async function musicExplore(ctx) {
  const { app } = ctx;
  await setView(app.page, 'music', 'explore');
  const win = await waitForWindow(app.display, app.pid, 'RuForge Music', 20000);
  if (!win) return { ok: false, detail: 'Music Explore opened but no "RuForge Music" surface window mapped within 20s' };
  await sleep(3000);
  const early = await sampleSurface(ctx, win.xid);
  await sleep(9000);
  const late = await sampleSurface(ctx, win.xid);
  await setView(app.page, 'music', 'home');
  await sleep(800);
  const hidden = !windowRect(app.display, win.xid)?.viewable;
  await setView(app.page, 'default');
  const ok = early.ok && late.ok && hidden;
  return { ok, detail: `after 3s ${early.text}; after 12s ${late.text}; ${hidden ? 'hidden again on leaving Explore' : 'still on screen after leaving Explore'}` };
}

export const SCENARIOS = [
  { id: 'startup', title: 'App starts, main UI renders, no panic', run: startup },
  { id: 'no-prompt', title: 'No camera or other portal prompt, even when the page lists devices', run: noPrompt },
  { id: 'notifications', title: 'Bell: expand Earlier, scroll to bottom, collapse', run: notifications },
  { id: 'file-drop', title: 'file:// drop keeps main on the app (Videos and Music)', run: fileDrop },
  { id: 'drag-out', title: 'Song drag-out: drag card, then out and back in', run: dragOut },
  { id: 'music-explore', title: 'Music Explore surface stays inside main', run: musicExplore },
  { id: 'anim-perf', title: 'Music right panel and expanded player frame times (report)', run: animPerf },
];
