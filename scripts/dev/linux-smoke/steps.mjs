// Runs the shot.mjs / record.mjs step format ({step, arg} JSON, or [kind, arg] pairs) against a
// WebKitGTK page, so one step list drives the Windows dev app over CDP and the Linux app here.
// There is no real mouse in this path: clicks and keys are dispatched in the page.
import { expandSteps } from '../record/steps.mjs';

export const RUNNABLE = ['eval', 'click', 'hover', 'key', 'wait', 'wait-for'];

// Views stay mounted while hidden, so a bare selector often hits an invisible duplicate first.
const VISIBLE = `(css) => [...document.querySelectorAll(css)].find((el) => {
  if (!el.getClientRects().length) return false;
  const s = getComputedStyle(el);
  return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0;
}) ?? null`;

const CLICK = `(el) => {
  el.scrollIntoView({ block: 'nearest' });
  const r = el.getBoundingClientRect();
  const at = { bubbles: true, cancelable: true, composed: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, button: 0 };
  el.dispatchEvent(new PointerEvent('pointerdown', { ...at, pointerId: 1, isPrimary: true }));
  el.dispatchEvent(new MouseEvent('mousedown', at));
  el.dispatchEvent(new PointerEvent('pointerup', { ...at, pointerId: 1, isPrimary: true }));
  el.dispatchEvent(new MouseEvent('mouseup', at));
  el.click();
}`;

const HOVER = `(el) => {
  const r = el.getBoundingClientRect();
  const at = { bubbles: true, composed: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 };
  el.dispatchEvent(new PointerEvent('pointerover', at));
  el.dispatchEvent(new PointerEvent('pointerenter', at));
  el.dispatchEvent(new MouseEvent('mouseover', at));
  el.dispatchEvent(new MouseEvent('mouseenter', at));
}`;

/** Playwright key names as KeyboardEvent fields: `Escape`, `Enter`, `Control+K`. */
function keyInit(combo) {
  const parts = combo.split('+');
  const key = parts.pop();
  const mods = new Set(parts.map((p) => p.toLowerCase()));
  return { key: key.length === 1 ? key.toLowerCase() : key, ctrlKey: mods.has('control'), shiftKey: mods.has('shift'), altKey: mods.has('alt'), metaKey: mods.has('meta') };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitVisible(page, css, ms) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (await page.evaluate(`!!(${VISIBLE})(${JSON.stringify(css)})`)) return;
    await sleep(150);
  }
  throw new Error(`nothing visible matches ${css} after ${ms}ms`);
}

async function onElement(page, css, fn) {
  await waitVisible(page, css, 5000);
  await page.evaluate(`(${fn})((${VISIBLE})(${JSON.stringify(css)}))`);
}

/** One step; eval results come back so a caller can report them. */
export async function runStep(page, kind, arg) {
  if (kind === 'eval') return page.evaluate(arg);
  if (kind === 'click') return onElement(page, arg, CLICK);
  if (kind === 'hover') return onElement(page, arg, HOVER);
  if (kind === 'wait') return sleep(Number(arg));
  if (kind === 'wait-for') return waitVisible(page, arg, 10000);
  if (kind === 'key') {
    const init = JSON.stringify(keyInit(arg));
    return page.evaluate(`(() => { const t = document.activeElement ?? document.body; for (const type of ['keydown', 'keyup']) t.dispatchEvent(new KeyboardEvent(type, { ...${init}, bubbles: true, cancelable: true, composed: true })); })()`);
  }
  throw new Error(`step --${kind} has no WebKit runner here (runs: ${RUNNABLE.join(', ')})`);
}

/** Runs a {step, arg} JSON file and returns every eval's value. A step list fails by throwing from an eval. */
export async function runScript(page, file) {
  const results = [];
  for (const [kind, arg] of expandSteps([['script', file]])) {
    try {
      const value = await runStep(page, kind, arg);
      if (kind === 'eval') results.push(value);
    } catch (e) {
      throw new Error(`step --${kind} ${arg.slice(0, 60)}: ${e.message.split('\n')[0]}`);
    }
  }
  return results;
}
