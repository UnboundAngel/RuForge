// What the Debugging tab's Agent app row reads: when the hidden copy last started and stopped and what
// an agent last shot with it. Times are epoch ms; the app reads the file through a debug-only command.
import { constants, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const AGENT_WORK_DIR = join(REPO_ROOT, '.agent-app');
const STATE_FILE = join(AGENT_WORK_DIR, 'state.json');

export function readState() {
  try {
    return JSON.parse(readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return {};
  }
}

export function updateState(patch) {
  mkdirSync(AGENT_WORK_DIR, { recursive: true });
  const tmp = `${STATE_FILE}.tmp`;
  writeFileSync(tmp, JSON.stringify({ ...readState(), ...patch }, null, 2));
  // The app may read mid-write; a rename swaps the whole file at once.
  renameSync(tmp, STATE_FILE);
}

function stamp(d = new Date()) {
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${p(d.getMilliseconds(), 3)}`;
}

/** First `<stem><ext>`, `<stem>_2<ext>`, ... not yet in `dir`, so a capture never overwrites another. */
function freeName(dir, stem, ext) {
  let file = `${stem}${ext}`;
  for (let n = 2; existsSync(join(dir, file)); n++) file = `${stem}_${n}${ext}`;
  return file;
}

/**
 * Files an agent's shot or clip into the dev window's Bug screenshots folder (Settings > Debugging), so
 * the maintainer sees agent work in the app, and records it as the last capture the Agent app row opens.
 * Returns the copy's path, or null when the folder is out of reach (the shot in .screenshots still stands).
 */
export function fileAgentCapture(tool, name, src) {
  let file = null;
  try {
    const dev = JSON.parse(readFileSync(join(REPO_ROOT, 'src-tauri', 'tauri.dev.conf.json'), 'utf8'));
    if (!process.env.APPDATA) throw new Error('APPDATA is not set');
    const dir = join(process.env.APPDATA, dev.identifier, 'dev-captures');
    mkdirSync(dir, { recursive: true });
    const safe = basename(name ?? 'capture').replace(/[^\w-]+/g, '_');
    file = freeName(dir, `agent_${safe}_${stamp()}`, extname(src));
    copyFileSync(src, join(dir, file), constants.COPYFILE_EXCL);
  } catch (e) {
    console.error(`agent capture not filed to Bug screenshots: ${e.message}`);
    file = null;
  }
  updateState({ lastCapture: { tool, name: name ?? null, at: Date.now(), file } });
  return file;
}
