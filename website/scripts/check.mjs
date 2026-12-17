#!/usr/bin/env node
/**
 * The website's own gate, so site pushes never wait on the app's checks and the other way round.
 *
 *   npm run check                                 fast: astro check, emdash rule, file-size rule
 *   npm run check -- --full                       also `npm run build` (includes scripts/check-seo.mjs)
 *   node website/scripts/check.mjs --rev <sha> --since <base>   text and size only for files changed in that range
 *   node website/scripts/check.mjs --tighten      lock in shrinkage in scripts/check-baseline.json
 *   add --json for one JSON object on stdout
 *
 * Exit codes: 0 ok, 1 a check failed, 2 usage. Baselines are shrink-only; paths are relative to website/.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exitWith, nestedEnv, printJson, useHints } from '../../scripts/agent-hint.mjs';

useHints();

const site = join(dirname(fileURLToPath(import.meta.url)), '..');
const baselinePath = join(site, 'scripts', 'check-baseline.json');
const CMD = 'node website/scripts/check.mjs';
const FLAGS = new Set(['--full', '--tighten', '--json', '--rev', '--since']);

const TEXT = /\.(tsx?|jsx?|mjs|cjs|css|astro|md|mdx|json|jsonl|html|txt|toml|ya?ml)$/;
const TEXT_SKIPPED = /(^|\/)package-lock\.json$|^scripts\/check-baseline\.json$/;
// Built from the code point so this file does not trip its own rule.
const EMDASH = new RegExp(String.fromCharCode(0x2014));

// First match wins; limits mirror the root scripts/file-size-check.mjs kinds that exist in the site.
const SCOPES = [
  { id: 'exempt', limit: Infinity, test: (p) => p.endsWith('.d.ts') || p.includes('/gen/') },
  { id: 'test', limit: 800, test: (p) => /\.test\.[cm]?[jt]sx?$/.test(p) || p.includes('/tests/') },
  { id: 'hook', limit: 400, test: (p) => /(^|\/)use[A-Z][^/]*\.tsx?$/.test(p) },
  { id: 'component', limit: 500, test: (p) => p.endsWith('.tsx') },
  { id: 'astro', limit: 600, test: (p) => p.endsWith('.astro') },
  { id: 'css', limit: 1000, test: (p) => p.endsWith('.css') },
  { id: 'script', limit: 400, test: (p) => /^scripts\/.*\.[cm]?js$/.test(p) },
  { id: 'module', limit: 500, test: (p) => /\.[cm]?[jt]s$/.test(p) },
];
const scopeFor = (p) => SCOPES.find((s) => s.test(p)) ?? null;
const limited = (p) => (scopeFor(p)?.limit ?? Infinity) !== Infinity;

const argv = process.argv.slice(2);
const json = argv.includes('--json');
const value = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : null);
const rev = value('--rev');
const since = value('--since');
const full = argv.includes('--full');
const tighten = argv.includes('--tighten');

function usage(message) {
  const error = { code: 'usage', message };
  const hint = `Fix the arguments; usage is \`${CMD} [--full] [--tighten] [--json] [--rev <sha> --since <base>]\`.`;
  if (json) printJson({ ok: false, exit_code: 2, error }, hint);
  else console.error(message);
  exitWith(2, hint);
}

const bareValues = new Set([rev, since].filter(Boolean));
for (const a of argv) {
  if (a.startsWith('--') && !FLAGS.has(a)) usage(`unknown flag ${a}`);
  if (!a.startsWith('--') && !bareValues.has(a)) usage(`unexpected argument ${a}`);
}
if (argv.includes('--rev') && !rev) usage('--rev needs a commit');
if (argv.includes('--since') && !since) usage('--since needs a commit');
if (Boolean(rev) !== Boolean(since)) usage('--rev and --since go together');
if (tighten && rev) usage('--tighten needs a full scan, not --rev/--since');

const git = (args) => execFileSync('git', args, { cwd: site, encoding: 'utf8', maxBuffer: 1 << 28 });
const gitList = (args) => git(args).split('\0').filter(Boolean);

function workingTexts(keep) {
  const out = new Map();
  for (const f of new Set(gitList(['ls-files', '--cached', '--others', '--exclude-standard', '-z']))) {
    const abs = join(site, f);
    if (keep(f) && existsSync(abs)) out.set(f, readFileSync(abs, 'utf8'));
  }
  return out;
}

function revTexts(sha, keep) {
  const entries = gitList(['ls-tree', '-r', '-z', sha])
    .map((line) => {
      const [meta, path] = line.split('\t');
      const [, type, id] = meta.split(' ');
      return { type, id, path };
    })
    .filter((e) => e.type === 'blob' && keep(e.path));
  if (!entries.length) return new Map();
  const res = spawnSync('git', ['cat-file', '--batch'], { cwd: site, input: `${entries.map((e) => e.id).join('\n')}\n`, maxBuffer: 1 << 30 });
  if (res.status !== 0) throw new Error(`git cat-file failed: ${res.stderr}`);
  const out = new Map();
  let pos = 0;
  for (const e of entries) {
    const nl = res.stdout.indexOf(0x0a, pos);
    const size = Number(res.stdout.subarray(pos, nl).toString('utf8').split(' ')[2]);
    out.set(e.path, res.stdout.subarray(nl + 1, nl + 1 + size).toString('utf8'));
    pos = nl + 1 + size + 1;
  }
  return out;
}

const touched = rev ? new Set(gitList(['diff', '--name-only', '--relative', '-z', since, rev])) : null;
const readTexts = (keep) => {
  const wanted = (p) => keep(p) && (!touched || touched.has(p));
  return rev ? revTexts(rev, wanted) : workingTexts(wanted);
};

function countLines(text) {
  const lines = text.split('\n');
  if (lines.at(-1) === '') lines.pop();
  return lines.length;
}

const loadBaseline = () => (existsSync(baselinePath) ? JSON.parse(readFileSync(baselinePath, 'utf8')) : {});
const baseline = loadBaseline();
const sortedObject = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

// Each check returns { name, ok, problems[], counts } where counts feed --tighten.
function textCheck() {
  const counts = new Map();
  const problems = [];
  for (const [path, text] of readTexts((p) => TEXT.test(p) && !TEXT_SKIPPED.test(p))) {
    const hits = [];
    text.split('\n').forEach((line, i) => EMDASH.test(line) && hits.push(i + 1));
    if (!hits.length) continue;
    counts.set(path, hits.length);
    const allowed = baseline.text?.[path] ?? 0;
    if (hits.length > allowed) problems.push(`${path}: ${hits.length} emdash line(s) (baseline ${allowed}), lines ${hits.slice(0, 8).join(', ')}; use a comma, colon or new sentence`);
  }
  return { name: 'text', ok: !problems.length, problems, counts };
}

function sizeCheck() {
  const counts = new Map();
  const problems = [];
  for (const [path, text] of readTexts(limited)) {
    const lines = countLines(text);
    const { limit, id } = scopeFor(path);
    counts.set(path, lines);
    const allowed = Math.max(limit, baseline['file-size']?.[path] ?? 0);
    if (lines > allowed) problems.push(`${path}: ${lines} lines (${id} limit ${limit}, baseline ${baseline['file-size']?.[path] ?? '-'}); split the file`);
  }
  return { name: 'file-size', ok: !problems.length, problems, counts };
}

const stripAnsi = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');

function typeCheck() {
  const bin = join(site, 'node_modules', 'astro', 'astro.js');
  if (!existsSync(bin)) return { name: 'astro-check', ok: false, problems: ['website/node_modules is missing; run `npm ci` in website/'], errors: null };
  const res = spawnSync(process.execPath, [bin, 'check', '--minimumSeverity', 'error'], { cwd: site, encoding: 'utf8', maxBuffer: 1 << 28, env: nestedEnv() });
  const out = stripAnsi(`${res.stdout}\n${res.stderr}`);
  const found = out.match(/^- (\d+) errors?/m);
  if (!found) return { name: 'astro-check', ok: false, problems: [`astro check did not report a result:\n${out.trim().split('\n').slice(-12).join('\n')}`], errors: null };
  const errors = Number(found[1]);
  const allowed = baseline['astro-check-errors'] ?? 0;
  const problems = errors > allowed ? [`${errors} type error(s), baseline ${allowed}; run \`npx astro check --minimumSeverity error\` in website/ and fix the new ones`] : [];
  return { name: 'astro-check', ok: !problems.length, problems, errors };
}

function buildCheck() {
  const res = spawnSync('npm', ['run', 'build'], { cwd: site, shell: true, encoding: 'utf8', maxBuffer: 1 << 28, env: nestedEnv() });
  if (res.status === 0) return { name: 'build', ok: true, problems: [] };
  const tail = stripAnsi(`${res.stdout}\n${res.stderr}`).trim().split('\n').slice(-25).join('\n');
  return { name: 'build', ok: false, problems: [`npm run build failed (includes check-seo):\n${tail}`] };
}

function tightenBaseline(results) {
  const next = { ...baseline };
  let lowered = 0;
  let dropped = 0;
  const lower = (key, counts, isOver) => {
    const prev = baseline[key] ?? {};
    const kept = {};
    for (const [path, base] of Object.entries(prev)) {
      const now = counts.get(path);
      if (now == null || !isOver(path, now)) dropped++;
      else {
        kept[path] = Math.min(base, now);
        if (kept[path] < base) lowered++;
      }
    }
    next[key] = sortedObject(kept);
  };
  lower('text', results.text.counts, (_, n) => n > 0);
  lower('file-size', results.size.counts, (p, n) => n > scopeFor(p).limit);
  const errors = results.types.errors;
  if (errors != null && errors < (baseline['astro-check-errors'] ?? 0)) {
    next['astro-check-errors'] = errors;
    lowered++;
  }
  writeFileSync(baselinePath, `${JSON.stringify(sortedObject(next), null, 2)}\n`);
  return { lowered, dropped };
}

const started = Date.now();
const types = typeCheck();
const text = textCheck();
const size = sizeCheck();
const results = [types, text, size];

if (tighten) {
  const { lowered, dropped } = tightenBaseline({ types, text, size });
  const hint = lowered || dropped
    ? `Lowered ${lowered} baseline(s) and dropped ${dropped} in website/scripts/check-baseline.json; commit it with this work.`
    : 'Website baselines already match the tree; nothing to lower.';
  if (json) printJson({ ok: true, exit_code: 0, lowered, dropped }, hint);
  else console.log(`website check: ${lowered} baseline(s) lowered, ${dropped} dropped`);
  exitWith(0, hint);
}

if (full && results.every((r) => r.ok)) results.push(buildCheck());

const failed = results.filter((r) => !r.ok);
const seconds = Math.round((Date.now() - started) / 100) / 10;
const summary = results.map((r) => ({ name: r.name, ok: r.ok, problems: r.problems }));
if (!failed.length) {
  const hint = `Website ${full ? 'full ' : ''}check passed in ${seconds}s (${results.map((r) => r.name).join(', ')}); nothing to fix${full ? '' : ', run `npm run check -- --full` in website/ before a deploy-affecting push'}.`;
  if (json) printJson({ ok: true, exit_code: 0, seconds, checks: summary }, hint);
  else console.log(`website check: ok (${results.map((r) => r.name).join(', ')}) in ${seconds}s`);
  exitWith(0, hint);
}

const hint = `Website check failed in ${failed.map((r) => r.name).join(', ')}; fix what is listed, never raise a baseline, then rerun \`${CMD}\`${rev ? ` --rev ${rev} --since ${since}` : ''}.`;
if (json) {
  printJson({ ok: false, exit_code: 1, seconds, checks: summary, error: { code: failed[0].name, message: failed.flatMap((r) => r.problems).join('\n') } }, hint);
} else {
  for (const r of failed) console.error(`website ${r.name}:\n${r.problems.map((p) => `  ${p}`).join('\n')}`);
}
exitWith(1, hint);
