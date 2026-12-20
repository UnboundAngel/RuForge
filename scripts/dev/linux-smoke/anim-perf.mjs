// Frame times of the Music animations that stuttered on Linux: the right panel closing and opening,
// and the expanded player. Report only: the numbers are the result, compare runs with --env A/Bs.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fmt, measureAnim, summarize } from './frames.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STORE = `const { useRuforgeStore: S } = await import('/src/store/ruforgeStore.ts');`;
const RUNS = 5;

/** 60s of silence with a cover, so the expanded player has art to blur and nothing reaches the speakers. */
function makeSong(dir) {
  const out = join(dir, 'smoke-perf-song.mp3');
  if (existsSync(out)) return out;
  // Two steps: muxed with the one-frame cover in a single run, ffmpeg ends the output after 0.05s,
  // and the player then skips through the library every frame, which swamps every measurement.
  const audio = join(dir, 'smoke-perf-audio.mp3');
  const cover = join(dir, 'smoke-perf-cover.jpg');
  ff(['-f', 'lavfi', '-t', '60', '-i', 'anullsrc=r=44100:cl=stereo', '-c:a', 'libmp3lame', audio]);
  ff(['-f', 'lavfi', '-i', 'testsrc2=s=600x600', '-frames:v', '1', cover]);
  ff(['-i', audio, '-i', cover, '-map', '0:a', '-map', '1', '-c', 'copy', '-disposition:v', 'attached_pic', '-metadata', 'title=Smoke perf', '-metadata', 'artist=linux-smoke', out]);
  rmSync(audio);
  rmSync(cover);
  return out;
}

const ff = (args) => {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args]);
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${String(r.stderr).trim().split('\n')[0]}`);
};

/** Eight albums of six tracks, each album its own cover, so Music Home has full shelves to reflow like a real library. */
function makeLibrary(dir, song) {
  const lib = join(dir, 'smoke-perf-library');
  if (existsSync(join(lib, 'a7-t5.mp3'))) return;
  mkdirSync(lib, { recursive: true });
  for (let a = 0; a < 8; a++) {
    const cover = join(lib, `cover${a}.jpg`);
    ff(['-f', 'lavfi', '-i', 'testsrc2=s=600x600', '-vf', `hue=h=${a * 45}`, '-frames:v', '1', cover]);
    for (let t = 0; t < 6; t++) {
      ff(['-i', song, '-i', cover, '-map', '0:a', '-map', '1', '-c', 'copy', '-disposition:v', 'attached_pic', '-metadata', `title=Track ${t + 1}`, '-metadata', `album=Album ${a + 1}`, '-metadata', `artist=Artist ${(a % 4) + 1}`, join(lib, `a${a}-t${t}.mp3`)]);
    }
  }
}

const click = (css) => `(() => { const all = [...document.querySelectorAll(${JSON.stringify(css)})].filter((b) => b.getClientRects().length); const b = all.at(-1); if (!b) throw new Error('no ${css.replaceAll("'", '')}'); b.click(); })()`;

async function startSong(page, song) {
  return page.evaluate(`(async () => {
    ${STORE}
    if (S.getState().navMode !== 'music') S.getState().setNavMode('music');
    S.getState().setMusicView('home');
    for (let i = 0; i < 20; i++) {
      await S.getState().fetchEntries({ forceReindex: true });
      const f = S.getState().entries.find((e) => e.path === ${JSON.stringify(song)});
      if (f) { await S.getState().handlePlayFile(f); return 'playing'; }
      await new Promise((r) => setTimeout(r, 400));
    }
    return 'song never showed in the library';
  })()`);
}

/** Each run times one direction of `a` then `b` from the settled state. */
async function pair(page, appPid, a, b, ms) {
  const runs = { a: [], b: [] };
  for (let i = 0; i < RUNS; i++) {
    runs.a.push(await measureAnim(page, a, { ms, appPid }));
    await sleep(500);
    runs.b.push(await measureAnim(page, b, { ms, appPid }));
    await sleep(500);
  }
  return { a: summarize(runs.a), b: summarize(runs.b) };
}

export async function animPerf(ctx) {
  const { app } = ctx;
  const cfg = join(app.profile, '.local', 'share', 'com.attic.ruforge.dev', 'library-config.json');
  const vault = existsSync(cfg) ? JSON.parse(readFileSync(cfg, 'utf8')).config?.internalVault : null;
  if (!vault) return { ok: false, detail: 'no internalVault in the profile library-config.json' };
  mkdirSync(vault, { recursive: true });
  const song = makeSong(vault);
  makeLibrary(vault, song);
  const state = await startSong(app.page, song);
  if (state !== 'playing') return { ok: false, detail: state };
  await sleep(2500);
  const hasPanel = await app.page.evaluate(`!!document.querySelector('[aria-label="Minimize panel"]')`);
  if (!hasPanel) await app.page.evaluate(click('[aria-label="Open queue panel"]'));
  await sleep(1200);
  const panel = await pair(app.page, app.pid, click('[aria-label="Minimize panel"]'), click('[aria-label="Open queue panel"]'), 600);
  const expand = await pair(app.page, app.pid, click('[aria-label="Expand player"]'), click('[aria-label="Collapse player"]'), 700);
  const rows = { 'panel close': panel.a, 'panel open': panel.b, expand: expand.a, collapse: expand.b };
  return { ok: true, detail: Object.entries(rows).map(([k, s]) => `${k}: ${fmt(s)}`).join('\n      '), rows };
}
