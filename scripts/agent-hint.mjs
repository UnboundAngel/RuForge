/**
 * Every terminal command an agent may run ends with one plain sentence that says what happened and
 * what to do next. `useHints()` prints it as the last line, `Hint: <sentence>`, on every exit:
 * process.exit, a natural end and a crash alike, so no exit path can drop it.
 *
 *   useHints();               once, in the entry file, before any exit
 *   setHint('...');           the sentence for the outcome about to end the run
 *   exitWith(1, '...');       set it and exit with that code
 *   failWith('msg', '...');   print msg to stderr, then exitWith(1, ...)
 *   printJson(value, '...');  JSON on stdout with a top-level "hint"; the Hint line moves to stderr
 *   nestedEnv({ ... });       env for a child command whose success this command reports itself
 *   handOffHint();            a dispatcher's last child already printed the closing hint
 */
import { writeSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const NESTED = 'RUFORGE_HINT_NESTED';
let sentence = null;
let jsonMode = false;
let crash = null;
let handedOff = false;

/** The command as an agent would type it, from the running entry file. */
export function commandName() {
  const entry = process.argv[1] ? relative(root, process.argv[1]).split('\\').join('/') : 'this script';
  return `node ${entry}`;
}

function fallback(code) {
  const name = commandName();
  if (crash) {
    const why = String(crash?.message ?? crash).split('\n')[0].slice(0, 200);
    return `\`${name}\` crashed (${why}); read the error above, fix its cause and rerun the same command.`;
  }
  if (code === 0) return `\`${name}\` finished without errors; nothing else to do for this run.`;
  return `\`${name}\` failed with exit code ${code}; read the lines above for the cause, fix it and rerun.`;
}

export function useHints() {
  // Node prints an uncaught error after 'exit' listeners run, which would bury the hint, so print it here instead.
  process.on('uncaughtException', (err) => {
    crash = err;
    console.error(err);
    process.exit(1);
  });
  process.on('exit', (code) => {
    // A parent that runs this as one step prints the closing hint itself; failures still explain themselves.
    if (process.env[NESTED] === '1' && code === 0 && !crash) return;
    if (handedOff && !crash) return;
    const text = crash || !sentence ? fallback(code) : sentence;
    try {
      writeSync(jsonMode || code !== 0 ? 2 : 1, `Hint: ${text}\n`);
    } catch {
      // stdout closed early (piped into head); nothing left to tell
    }
  });
}

export function setHint(text) {
  sentence = text;
}

/** For a dispatcher whose last act ran a child that printed the closing hint already. */
export function handOffHint() {
  handedOff = true;
}

export function exitWith(code, text) {
  sentence = text;
  process.exit(code);
}

export function failWith(message, text) {
  console.error(message);
  exitWith(1, text);
}

/** Objects get `hint` as their last field; arrays and other values are wrapped as `{ result, hint }`. */
export function printJson(value, text) {
  sentence = text;
  jsonMode = true;
  const isObject = value && typeof value === 'object' && !Array.isArray(value);
  console.log(JSON.stringify(isObject ? { ...value, hint: text } : { result: value, hint: text }, null, 2));
}

export function nestedEnv(extra = {}) {
  return { ...process.env, [NESTED]: '1', ...extra };
}
