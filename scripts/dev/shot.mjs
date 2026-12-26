// Screenshots and light driving of the hidden agent app over WebView2 CDP; it starts on its own if
// down. The maintainer's dev window cannot be driven: read it with scripts/dev/dev-logs.mjs.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exitWith, printJson, setHint, useHints } from '../agent-hint.mjs';
import { fileAgentCapture } from './agent-app/state.mjs';
import { connectApp, fail, pickAppPage } from './record/args.mjs';
import { expandSteps } from './record/steps.mjs';

useHints();
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
// Steps run in the order given; everything else in VALUE is a single option.
// --script <file.json> expands in place into {step, arg} steps; scripts/dev/smoke-steps/ lists share it with linux-smoke.mjs.
const STEP = new Set(['--eval', '--hover', '--click', '--key', '--wait', '--wait-for', '--script']);
const VALUE = new Set([...STEP, '--selector', '--settle', '--page', '--port', '--scale']);

function parseArgs(argv) {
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

const opts = parseArgs(process.argv.slice(2));
try {
  opts.steps = expandSteps(opts.steps);
} catch (e) {
  fail(e.message);
}
const settle = Number(opts.settle ?? 300);
// Half size by default keeps shots cheap to read; --scale 1 for full resolution.
const scale = Number(opts.scale ?? 0.5);
if (!(scale > 0 && scale <= 1)) fail('--scale must be in (0, 1]');

const browser = await connectApp(opts);
const pages = browser.contexts().flatMap((c) => c.pages());

if (opts.flags.has('--list')) {
  for (const [i, p] of pages.entries()) console.log(`${i}\t${await p.title()}\t${p.url()}`);
  exitWith(0, `Listed ${pages.length} webview page(s); pass \`--page <part of its url>\` to shoot one that is not the main window.`);
}

const page = await pickAppPage(pages, opts.page);
if (!page) {
  fail(`no page matches ${opts.page ?? '(main)'}. Run with --list`, 'No webview page matched, so nothing ran; run `node scripts/dev/shot.mjs --list` and pass part of the right url to --page.');
}

try {
  // Views stay mounted while hidden, so a bare selector often hits an invisible duplicate first.
  const visible = (css) => page.locator(css).filter({ visible: true }).first();
  for (const [kind, arg] of opts.steps) {
    if (kind === 'eval') {
      // Print the result so agents never throw just to read a value back.
      const result = await page.evaluate((src) => (0, eval)(src), arg);
      if (result !== undefined) console.log(typeof result === 'string' ? result : JSON.stringify(result));
    } else if (kind === 'hover') await visible(arg).hover({ timeout: 5000 });
    else if (kind === 'click') await visible(arg).click({ timeout: 5000 });
    else if (kind === 'key') await page.keyboard.press(arg);
    else if (kind === 'wait') await page.waitForTimeout(Number(arg));
    else if (kind === 'wait-for') await visible(arg).waitFor({ timeout: 10000 });
    else throw new Error(`step --${kind} is a record.mjs step; shot.mjs runs eval, hover, click, key, wait and wait-for`);
  }
  if (opts.flags.has('--state')) {
    const state = await page.evaluate(() => ({ url: location.href, title: document.title, hash: location.hash }));
    printJson(state, `The page is "${state.title}" at ${state.hash || 'its root route'}; drive it with --click or --key steps, or add a <name> to screenshot it.`);
  }
  if (opts.name) {
    await page.waitForTimeout(settle);
    const out = join(repoRoot, '.screenshots', `${opts.name}.png`);
    mkdirSync(dirname(out), { recursive: true });
    // The app keeps zero-size duplicates (e.g. a hidden brand h1), so target the first visible match.
    const box = opts.selector
      ? await page.locator(opts.selector).filter({ visible: true }).first().boundingBox({ timeout: 5000 })
      : await page.evaluate(() => ({ x: 0, y: 0, width: innerWidth, height: innerHeight }));
    if (!box) fail(`no visible element for ${opts.selector}`, `No screenshot was saved because nothing visible matches ${opts.selector}; open the view that shows it first, or check the selector.`);
    // Playwright has no output scale, so capture through CDP, which downsamples in the renderer.
    const cdp = await page.context().newCDPSession(page);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', clip: { ...box, scale } });
    writeFileSync(out, Buffer.from(data, 'base64'));
    fileAgentCapture('shot', opts.name, out);
    const rel = relative(repoRoot, out).replaceAll('\\', '/');
    console.log(rel);
    setHint(`Saved ${rel}; open it to check your work, and link it as [${opts.name}.png](${rel}) when you mention it. Close anything the steps opened; the island, miniplayer, game overlay and fullscreen show on Angel's real screen.`);
  } else if (!opts.flags.has('--state') && !opts.steps.length) {
    fail(
      'usage: node scripts/dev/shot.mjs <name> [--selector css] [--eval js]... [--hover css] [--click css] [--key k] [--wait ms] [--wait-for css] [--script steps.json] [--settle ms] [--scale 0.5] [--page substr] | --list | --state\n(drives the hidden agent app, started if down; your dev window: node scripts/dev/dev-logs.mjs)',
      'Nothing ran because no screenshot name, step or --state was given; rerun as `node scripts/dev/shot.mjs <name>` plus any steps.',
    );
  } else if (!opts.flags.has('--state')) {
    setHint(`Ran ${opts.steps.length} step(s) without a screenshot; add a <name> to capture the result, and close anything the steps opened (island, miniplayer, game overlay and fullscreen show on Angel's real screen).`);
  }
} catch (e) {
  fail(`shot failed: ${e.message.split('\n')[0]}`, `A step failed, so no screenshot was saved (${e.message.split('\n')[0].slice(0, 120)}); check the selector is visible in the current view and rerun.`);
}

// No browser.close(): exiting drops the CDP socket and leaves the app running.
process.exit(0);
