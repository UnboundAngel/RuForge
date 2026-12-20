// Read-only view of a running RuForge debug window's logs: the webview console (mirrored to
// console.log by dev builds) and the Rust log. No CDP, no input: the dev window cannot be driven
// from here. To drive and shoot the app, use the hidden agent copy (scripts/dev/agent-app.mjs).
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exitWith, failWith, printJson, setHint, useHints } from '../agent-hint.mjs';

useHints();
const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const TAIL_BYTES = 1024 * 1024;
const LEVELS = ['TRACE', 'DEBUG', 'INFO', 'WARN', 'ERROR'];
const HEADER = /^\[(\d{4}-\d{2}-\d{2})\]\[(\d{2}:\d{2}:\d{2})\]\[([^\]]*)\]\[(\w+)\] ?(.*)$/;

const HELP = `Read the dev window's logs without controlling it (webview console + Rust log).

usage: node scripts/dev/dev-logs.mjs [options]

  --agent               read the hidden agent app instead of your dev window
  --source <s>          all (default) | console | rust
  --level <l>           lowest level shown: debug | info (default) | warn | error
  --grep <text>         only entries containing <text> (case-insensitive)
  --lines <n>           last n entries (default 60)
  --follow              keep printing new entries until Ctrl+C
  --json                one JSON object: { entries, files }`;

function parseArgs(argv) {
  const opts = { agent: false, source: 'all', level: 'info', grep: null, lines: 60, follow: false, json: false };
  const value = (i) => argv[i + 1] ?? failWith(`${argv[i]} needs a value`, `Nothing was read; give ${argv[i]} a value, or run \`node scripts/dev/dev-logs.mjs --help\`.`);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') exitWith(0, (console.log(HELP), 'Printed usage and read nothing; rerun with the options you need, e.g. `node scripts/dev/dev-logs.mjs --level warn`.'));
    else if (a === '--agent' || a === '--follow' || a === '--json') opts[a.slice(2)] = true;
    else if (['--source', '--level', '--grep', '--lines'].includes(a)) opts[a.slice(2)] = value(i++);
    else exitWith(2, (console.error(`unknown argument ${a}`), 'Nothing was read because of an unknown argument; run `node scripts/dev/dev-logs.mjs --help` for the options.'));
  }
  opts.lines = Number(opts.lines);
  if (!['all', 'console', 'rust'].includes(opts.source) || !LEVELS.includes(opts.level.toUpperCase()) || !(opts.lines > 0)) {
    exitWith(2, (console.error('bad --source, --level or --lines value'), 'Nothing was read; --source is all|console|rust, --level debug|info|warn|error, --lines a positive number.'));
  }
  return opts;
}

function logDir(agent) {
  const conf = JSON.parse(readFileSync(join(repoRoot, 'src-tauri', 'tauri.dev.conf.json'), 'utf8'));
  const id = agent ? `${conf.identifier}.agent` : conf.identifier;
  const base = process.platform === 'win32' ? process.env.LOCALAPPDATA : (process.env.XDG_DATA_HOME ?? join(homedir(), '.local', 'share'));
  return join(base, id, 'logs');
}

function logFiles(dir, source) {
  if (!existsSync(dir)) return [];
  const names = readdirSync(dir).filter((n) => n.endsWith('.log') && !n.startsWith('console.old'));
  return names
    .map((n) => ({ kind: n === 'console.log' ? 'console' : 'rust', path: join(dir, n) }))
    .filter((f) => source === 'all' || f.kind === source);
}

function readFrom(path, start) {
  const size = statSync(path).size;
  const from = Math.max(0, Math.min(start, size));
  const fd = openSync(path, 'r');
  try {
    const buf = Buffer.alloc(size - from);
    readSync(fd, buf, 0, buf.length, from);
    return { text: buf.toString('utf8'), end: size };
  } finally {
    closeSync(fd);
  }
}

function parse(text, kind) {
  const entries = [];
  for (const line of text.split('\n')) {
    const m = HEADER.exec(line);
    if (m) entries.push({ time: `${m[1]}T${m[2]}Z`, source: kind, from: m[3], level: m[4].toUpperCase(), text: m[5] });
    else if (entries.length && line.trim()) entries.at(-1).text += `\n${line.replace(/^ {2}/, '')}`;
  }
  return entries;
}

function keep(opts) {
  const min = LEVELS.indexOf(opts.level.toUpperCase());
  const needle = opts.grep?.toLowerCase();
  return (e) => LEVELS.indexOf(e.level) >= min && (!needle || e.text.toLowerCase().includes(needle));
}

const show = (e) => {
  const time = e.time.slice(11, 19);
  console.log(`${time} ${e.level.padEnd(5)} [${e.from}] ${e.text.replaceAll('\n', '\n    ')}`);
};

function follow(files, opts, offsets) {
  setHint('Stopped following; rerun `node scripts/dev/dev-logs.mjs --follow` to watch again.');
  process.on('SIGINT', () => exitWith(0, 'Stopped following the logs; nothing was changed in the app.'));
  const filter = keep(opts);
  setInterval(() => {
    for (const f of files) {
      if (!existsSync(f.path)) continue;
      // A smaller file means the app rotated it; start the new one from the top.
      const start = statSync(f.path).size < offsets.get(f.path) ? 0 : offsets.get(f.path);
      const { text, end } = readFrom(f.path, start);
      offsets.set(f.path, end);
      parse(text, f.kind).filter(filter).forEach(show);
    }
  }, 500);
}

const opts = parseArgs(process.argv.slice(2));
const dir = logDir(opts.agent);
const files = logFiles(dir, opts.source);
const who = opts.agent ? 'agent app' : 'dev window';
if (!files.length) {
  failWith(`No ${opts.source === 'all' ? '' : `${opts.source} `}logs in ${dir}.`, `The ${who} has written no logs yet; start it (${opts.agent ? '`node scripts/dev/agent-app.mjs start`' : '`npm run dev:app`'}) and rerun.`);
}

const offsets = new Map();
const all = files.flatMap((f) => {
  const size = statSync(f.path).size;
  const { text, end } = readFrom(f.path, size - TAIL_BYTES);
  offsets.set(f.path, end);
  // The first line of a mid-file read is usually cut, so it is dropped.
  return parse(size > TAIL_BYTES ? text.slice(text.indexOf('\n') + 1) : text, f.kind);
});
const entries = all.filter(keep(opts)).sort((a, b) => a.time.localeCompare(b.time)).slice(-opts.lines);
const noConsole = opts.source !== 'rust' && !files.some((f) => f.kind === 'console');
const note = noConsole ? ` No console.log yet: the ${who} was started before the console mirror existed or has logged nothing; restart it to get console lines.` : '';

if (opts.json) {
  printJson({ ok: true, who, dir, files: files.map((f) => f.path), entries }, `Read ${entries.length} entr${entries.length === 1 ? 'y' : 'ies'} from the ${who} (read-only).${note}`);
} else {
  entries.forEach(show);
  setHint(`Showed the last ${entries.length} log entr${entries.length === 1 ? 'y' : 'ies'} from the ${who} (read-only); add --level warn, --grep <text> or --follow to narrow or watch.${note}`);
}
if (opts.follow && !opts.json) follow(files, opts, offsets);
