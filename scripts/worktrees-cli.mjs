import { exitWith, printJson } from './agent-hint.mjs';

export function parseArgs(argv) {
  const o = { json: false, force: false, dryRun: false, unmark: false, minutes: 10, mark: null, files: [] };
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') o.json = true;
    else if (a === '--files') while (argv[i + 1] && !argv[i + 1].startsWith('--')) o.files.push(argv[++i]);
    else if (a === '--force') o.force = true;
    else if (a === '--dry-run') o.dryRun = true;
    else if (a === '--unmark') o.unmark = true;
    else if (a === '--minutes') o.minutes = Number(argv[++i]);
    else if (a === '--mark') o.mark = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : '';
    else if (a.startsWith('--')) return { error: `Unknown flag ${a}` };
    else positional.push(a);
  }
  if (!Number.isFinite(o.minutes) || o.minutes < 0) return { error: '--minutes needs a non-negative number' };
  return { o, positional };
}

export function emit(r, json) {
  if (json) {
    const body = r.ok ? { ok: true, exit_code: r.code, ...r.data } : { ok: false, exit_code: r.code, error: r.error, ...r.data };
    printJson(body, r.hint);
  } else {
    (r.ok ? console.log : console.error)(r.text);
  }
  exitWith(r.code, r.hint);
}
