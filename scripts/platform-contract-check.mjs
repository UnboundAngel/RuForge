#!/usr/bin/env node
/**
 * Linux platform contract (scripts/platform-contract.json): every Tauri command registered in lib.rs
 * (and the Games list in games/mod.rs) must be listed with the platforms it supports, and Windows-only
 * Rust items must either have a Linux counterpart or be marked windows / hidden-on-linux with a reason.
 *
 *   node scripts/platform-contract-check.mjs                               working tree
 *   node scripts/platform-contract-check.mjs --rev <sha> --since <base>    files changed since base (pre-push)
 *   node scripts/platform-contract-check.mjs --json | --seed | --tighten
 *
 * Existing windows-only items without a counterpart sit in scripts/platform-contract-baseline.json
 * (path to count, shrink-only), like the other *-baseline.json files.
 */
import { pathToFileURL } from 'node:url';
import { commandName, printJson, setHint, useHints } from './agent-hint.mjs';
import { baselineStore, revArgs, revTexts, touchedBetween, workingTreeTexts } from './baseline-lib.mjs';
import { tightenHint } from './findings-gate.mjs';

const BASELINE = 'platform-contract-baseline.json';
const CONTRACT = 'scripts/platform-contract.json';
const LIB = 'src-tauri/src/lib.rs';
const GAMES_MOD = 'src-tauri/src/games/mod.rs';
const PLATFORMS = ['both', 'windows', 'linux', 'hidden-on-linux'];

const WIN_GATE = /^#\[cfg\((?:windows|target_os\s*=\s*"windows"|all\(\s*(?:windows|target_os\s*=\s*"windows")\b.*)\)\]/;
const OTHER_GATE = /^#\[cfg\((?:not\((?:windows|target_os\s*=\s*"windows")\)|.*(?:\bunix\b|target_os\s*=\s*"linux").*)\)\]/;
const ITEM = /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+|unsafe\s+|extern\s+"[^"]*"\s+)*(fn|mod|const|static)\s+(\w+)/;

/** Strings and trailing comments out, so braces in them do not count. */
function clean(line) {
  return line
    .replace(/"(?:[^"\\]|\\.)*"/g, '""')
    .replace(/'(?:\\.|[^'\\])'/g, "''")
    .replace(/\/\/.*$/, '');
}

/** Index of the line that ends the statement or item starting at `from`. */
function endOfItem(lines, from) {
  let depth = 0;
  for (let k = from; k < lines.length; k++) {
    const text = clean(lines[k]);
    for (const ch of text) {
      if ('([{'.includes(ch)) depth++;
      else if (')]}'.includes(ch)) depth--;
    }
    const tail = text.trim();
    if (depth <= 0 && (/[;,}]$/.test(tail) || (depth === 0 && /\}\s*[;,]?$/.test(tail)))) return k;
  }
  return lines.length - 1;
}

/** First line after `at` that is not an attribute or doc comment. */
function itemStart(lines, at) {
  let j = at + 1;
  while (j < lines.length && /^\s*(#\[|\/\/\/|\/\/!)/.test(lines[j]) && !/^\s*$/.test(lines[j])) j++;
  return j;
}

/** Attribute lines directly above line `at`. */
function attrsAbove(lines, at) {
  const out = [];
  for (let j = at - 1; j >= 0 && /^\s*(#\[|\/\/\/)/.test(lines[j]); j--) out.push(lines[j].trim());
  return out;
}

/** Windows-gated items and ranges, plus names that have a non-Windows definition, for one file. */
export function scanFile(text) {
  const lines = text.split(/\r?\n/);
  const gated = new Set();
  const items = [];
  const counterparts = new Set();
  for (let i = 0; i < lines.length; i++) {
    const attr = lines[i].trim();
    const isWin = WIN_GATE.test(attr);
    if (!isWin && !OTHER_GATE.test(attr)) continue;
    const start = itemStart(lines, i);
    const m = ITEM.exec(lines[start] ?? '');
    if (!isWin) {
      if (m) counterparts.add(m[2]);
      continue;
    }
    const end = endOfItem(lines, start);
    for (let k = i; k <= end; k++) gated.add(k);
    if (m) {
      const isCommand = attrsAbove(lines, start).some((a) => a.startsWith('#[tauri::command'));
      items.push({ kind: m[1], name: m[2], line: start, isCommand });
    }
  }
  return { lines, gated, items, counterparts };
}

/** Names registered in generate_handler![...] with the cfg attribute that precedes each, if any. */
export function handlerEntries(libText, gamesText) {
  const out = [];
  const lines = libText.split(/\r?\n/);
  let inside = false;
  let gate = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!inside) {
      if (line.startsWith('tauri::generate_handler![')) inside = true;
      continue;
    }
    if (line === ']') break;
    if (line.startsWith('#[cfg(')) {
      gate = line;
      continue;
    }
    const m = /^([\w:]+),$/.exec(line);
    if (!m) continue;
    out.push({ name: m[1].split('::').pop(), gate });
    gate = null;
  }
  if (gamesText) {
    const block = /\$callback!\(([\s\S]*?)\n\s*\)/.exec(gamesText);
    for (const m of (block?.[1] ?? '').matchAll(/([\w:]+),/g)) out.push({ name: m[1].split('::').pop(), gate: null, games: true });
  }
  return out;
}

/** Flattens the contract's command groups into name -> entry, collecting shape errors. */
export function flattenContract(contract) {
  const errors = [];
  const byName = new Map();
  for (const [group, g] of Object.entries(contract.commands ?? {})) {
    if (!PLATFORMS.includes(g.platforms)) errors.push(`commands.${group}: platforms must be one of ${PLATFORMS.join(', ')}`);
    else if (g.platforms !== 'both' && !g.reason) errors.push(`commands.${group}: platforms "${g.platforms}" needs a "reason"`);
    for (const name of g.names ?? []) {
      if (byName.has(name)) errors.push(`commands: "${name}" is listed twice (${byName.get(name).group} and ${group})`);
      byName.set(name, { group, platforms: g.platforms, optional: Boolean(g.optional) });
    }
  }
  for (const [id, f] of Object.entries(contract.features ?? {})) {
    if (!PLATFORMS.includes(f.platforms)) errors.push(`features.${id}: platforms must be one of ${PLATFORMS.join(', ')}`);
    else if (f.platforms !== 'both' && !f.reason) errors.push(`features.${id}: platforms "${f.platforms}" needs a "reason"`);
  }
  return { byName, errors };
}

/** Everything the check can fail on, from file texts keyed by repo path. Pure, so tests feed it strings. */
export function evaluate({ contract, texts, touched = null }) {
  const failures = [];
  const fail = (code, file, message, fix) => failures.push({ code, file, message, fix });
  const { byName, errors } = flattenContract(contract);
  for (const e of errors) fail('contract-shape', CONTRACT, e, `Edit ${CONTRACT} so every group has valid "platforms" and a "reason" when not "both".`);

  const libText = texts.get(LIB);
  const gamesText = texts.get(GAMES_MOD) ?? null;
  const entries = libText ? handlerEntries(libText, gamesText) : [];
  const registered = new Set(entries.map((e) => e.name));
  for (const e of entries) {
    const entry = byName.get(e.name);
    if (!entry) {
      fail('unlisted-command', e.games ? GAMES_MOD : LIB, `command "${e.name}" is registered but not in the contract`,
        `Add "${e.name}" to a group under "commands" in ${CONTRACT} with its platforms ("both" if it works on Linux too).`);
    } else if (e.gate && WIN_GATE.test(e.gate) && entry.platforms !== 'windows' && entry.platforms !== 'hidden-on-linux') {
      fail('gated-command', LIB, `command "${e.name}" is registered under ${e.gate} but the contract says "${entry.platforms}"`,
        `Move "${e.name}" to a "windows" or "hidden-on-linux" group with a reason in ${CONTRACT}, or add a Linux counterpart and drop the gate.`);
    }
  }
  if (libText) {
    for (const [name, entry] of byName) {
      if (registered.has(name) || (entry.optional && !gamesText)) continue;
      fail('stale-command', CONTRACT, `contract lists "${name}" (group ${entry.group}) but no invoke_handler registers it`,
        `Remove "${name}" from commands.${entry.group} in ${CONTRACT}.`);
    }
  }

  const scans = new Map();
  for (const [path, text] of texts) if (path.endsWith('.rs') && /(^|\W)cfg\(/.test(text)) scans.set(path, scanFile(text));
  const allowed = new Set(Object.keys(contract.windowsItems ?? {}));
  const wholeFile = windowsOnlyFiles(scans);
  for (const [path, scan] of scans) {
    if (wholeFile.has(path) || (touched && !touched.has(path))) continue;
    for (const item of scan.items) {
      if (item.kind === 'const' || item.kind === 'static') continue;
      if (scan.counterparts.has(item.name) || allowed.has(item.name)) continue;
      if (item.isCommand) {
        const entry = byName.get(item.name);
        if (entry && (entry.platforms === 'windows' || entry.platforms === 'hidden-on-linux')) continue;
        fail('windows-command', path, `${item.kind} "${item.name}" (line ${item.line + 1}) is a command gated to Windows with no Linux stub`,
          `Add a #[cfg(not(windows))] stub named ${item.name}, or list it as "windows" or "hidden-on-linux" with a reason in ${CONTRACT}.`);
        continue;
      }
      if (referencedUngated(item, path, scan, scans, wholeFile)) {
        fail('windows-item', path, `${item.kind} "${item.name}" (line ${item.line + 1}) is cfg(windows) but used from code that also builds on Linux`,
          `Add a #[cfg(not(windows))] or #[cfg(target_os = "linux")] ${item.kind} ${item.name}, gate the callers, or add "${item.name}" under "windowsItems" in ${CONTRACT} with a reason.`);
      }
    }
  }
  return failures;
}

/** Files that only compile on Windows because their `mod x;` line in the parent is cfg(windows). */
function windowsOnlyFiles(scans) {
  const files = new Set();
  for (const [path, scan] of scans) {
    const dir = path.replace(/\/[^/]+$/, '');
    const own = /\/(mod|lib|main)\.rs$/.test(path) ? dir : path.replace(/\.rs$/, '');
    for (const item of scan.items) {
      if (item.kind === 'mod' && /;\s*$/.test(scan.lines[item.line])) {
        files.add(`${own}/${item.name}.rs`);
        files.add(`${own}/${item.name}/mod.rs`);
      }
    }
  }
  return files;
}

function referencedUngated(item, path, scan, scans, wholeFile) {
  const word = new RegExp(`\\b${item.name}\\b`);
  const viaPath = new RegExp(`\\b${item.name}::`);
  const hit = (s, re, skipLine) => s.lines.some((l, k) => k !== skipLine && !s.gated.has(k) && re.test(clean(l)));
  if (hit(scan, word, item.line)) return true;
  if (item.kind !== 'mod') return false;
  for (const [other, s] of scans) if (other !== path && !wholeFile.has(other) && hit(s, viaPath, -1)) return true;
  return false;
}

/** Violations per file, the shape the shrink-only baseline stores. */
export function perFile(failures) {
  const out = new Map();
  for (const f of failures) if (f.code === 'windows-item') out.set(f.file, [...(out.get(f.file) ?? []), f]);
  return out;
}

function main() {
  useHints();
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const { rev, since } = revArgs(args);
  const touched = rev && since ? touchedBetween(since, rev) : null;
  const keep = (p) => p === CONTRACT || (p.startsWith('src-tauri/src/') && p.endsWith('.rs'));
  const texts = rev ? revTexts(rev, keep) : workingTreeTexts(keep);
  const contract = JSON.parse(texts.get(CONTRACT) ?? '{}');
  const all = evaluate({ contract, texts, touched });

  const store = baselineStore(BASELINE);
  const counts = new Map([...perFile(all)].map(([file, list]) => [file, list.length]));
  if (args.includes('--seed') || args.includes('--tighten')) {
    if (touched) {
      setHint(`Nothing was written; rerun \`${commandName()} --tighten\` (or --seed) without --rev and --since.`);
      process.exit(1);
    }
    if (args.includes('--seed')) {
      if (counts.size) store.seed(counts);
      setHint(`platform-contract wrote ${counts.size} file baseline(s); seeding is for adopting the check only.`);
    } else {
      const [lowered, dropped] = store.tighten(counts, (_, n) => n > 0);
      setHint(tightenHint('platform-contract', lowered, dropped));
    }
    return;
  }

  const baselines = store.load();
  const failures = all.filter((f) => f.code !== 'windows-item' || (counts.get(f.file) ?? 0) > (baselines[f.file] ?? 0));
  const scope = touched ? 'the files this push changes' : 'the working tree';
  const hint = failures.length
    ? `platform-contract blocked ${failures.length} problem(s) in ${scope}; apply the fix under each failure above, then rerun \`${commandName()}\`.`
    : `platform-contract found no gaps in ${scope}; nothing to fix.`;
  if (json) {
    printJson({ ok: !failures.length, exit_code: failures.length ? 1 : 0, failures, ...(failures.length ? { error: { code: failures[0].code, message: failures[0].message } } : {}) }, hint);
  } else {
    setHint(hint);
    for (const f of failures) console.error(`platform-contract: ${f.file}\n  ${f.message}\n  Fix: ${f.fix}`);
  }
  if (failures.length) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
