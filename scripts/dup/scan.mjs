/**
 * Copy-paste detector for TS/TSX. Finds token windows that appear in several places after
 * literals and names are blanked, so a block copied with new labels and keys still counts.
 */

const WINDOW = 50;
/** Rows up to this many tokens are table rows, which is the shape we want, not copies. */
const MAX_ROW_PERIOD = 40;

const KEYWORDS = new Set(
  (
    'abstract as async await break case catch class const continue debugger default delete do else enum export ' +
    'extends false finally for from function if implements import in instanceof interface let new null of private ' +
    'protected public readonly return satisfies static super switch this throw true try type typeof undefined var void while yield'
  ).split(' '),
);

const TOKEN =
  /\/\/[^\n]*|\/\*[\s\S]*?\*\/|`(?:\\[\s\S]|[^`\\])*`|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|\d[\w.]*|[A-Za-z_$][\w$]*|=>|===|!==|==|!=|<=|>=|&&|\|\||\?\?|\?\.|\.\.\.|\S/g;

const IMPORT = /^(?:import|export)\b[^;]*?\bfrom\s*(['"])[^'"\n]*\1;?|^import\s*(['"])[^'"\n]*\2;?/gm;

export const isScanned = (path) =>
  /^src\/.*\.tsx?$/.test(path) && !/\.(test|spec)\.tsx?$/.test(path) && !path.endsWith('.d.ts') && !path.includes('/gen/');

/** Imports are blanked (same length, newlines kept) so line numbers stay true. */
function tokenize(text) {
  const src = text.replace(IMPORT, (m) => m.replace(/[^\n]/g, ' '));
  const toks = [];
  const lines = [];
  let line = 1;
  let last = 0;
  for (const m of src.matchAll(TOKEN)) {
    for (let i = last; i < m.index; i++) if (src.charCodeAt(i) === 10) line++;
    last = m.index;
    const t = m[0];
    if (t.startsWith('//') || t.startsWith('/*')) continue;
    const c = t[0];
    let norm = t;
    if (c === '"' || c === "'" || c === '`') norm = 'S';
    else if (c >= '0' && c <= '9') norm = 'N';
    else if (/[A-Za-z_$]/.test(c) && !KEYWORDS.has(t)) norm = 'I';
    toks.push(norm);
    lines.push(line);
  }
  return { toks, lines };
}

/**
 * Runs of short rows (store selectors, prop lists, table entries) collapse to their first row, so a list
 * of similar one-liners never reads as a copied block, and a copied block still matches across lists.
 */
function collapseRows(ids, lines) {
  const n = ids.length;
  const drop = new Uint8Array(n);
  for (let p = 1; p <= MAX_ROW_PERIOD; p++) {
    let run = 0;
    for (let i = n - p - 1; i >= -1; i--) {
      if (i >= 0 && ids[i] === ids[i + p]) {
        run++;
        continue;
      }
      if (run >= p) drop.fill(1, i + 1 + p, i + 1 + p + run);
      run = 0;
    }
  }
  const keep = [];
  for (let i = 0; i < n; i++) if (!drop[i]) keep.push(i);
  return { ids: Int32Array.from(keep, (i) => ids[i]), lines: keep.map((i) => lines[i]) };
}

const MOD = 2 ** 31 - 1;
const BASE = 1_000_003;

/**
 * files: Map<path, text>. Returns per path the line sets covered by windows seen 2 times (`pair`)
 * and 3 or more times (`many`), plus the groups for reporting.
 */
export function scan(files) {
  const vocab = new Map();
  const docs = [];
  for (const [path, text] of files) {
    const { toks, lines } = tokenize(text);
    const raw = Int32Array.from(toks, (t) => {
      let id = vocab.get(t);
      if (id == null) vocab.set(t, (id = vocab.size + 1));
      return id;
    });
    docs.push({ path, ...collapseRows(raw, lines) });
  }

  let pow = 1;
  for (let i = 1; i < WINDOW; i++) pow = (pow * BASE) % MOD;
  const seen = new Map();
  docs.forEach((d, di) => {
    let h = 0;
    for (let i = 0; i < d.ids.length; i++) {
      if (i >= WINDOW) h = (h - ((d.ids[i - WINDOW] * pow) % MOD) + MOD) % MOD;
      h = (h * BASE + d.ids[i]) % MOD;
      const s = i - WINDOW + 1;
      if (s < 0) continue;
      const at = seen.get(h);
      if (at) at.push(di, s);
      else seen.set(h, [di, s]);
    }
  });

  const result = new Map(docs.map((d) => [d.path, { pair: new Set(), many: new Set() }]));
  const groups = [];
  for (const flat of seen.values()) {
    if (flat.length < 4) continue;
    const hits = [];
    for (let k = 0; k < flat.length; k += 2) {
      const d = docs[flat[k]];
      const s = flat[k + 1];
      if (!sameWindow(d, s, docs[flat[0]], flat[1])) continue;
      const prev = hits.findLast((h) => h.d === d);
      if (prev && s - prev.s < WINDOW) continue;
      hits.push({ d, s });
    }
    if (hits.length < 2) continue;
    const kind = hits.length >= 3 ? 'many' : 'pair';
    // Only lines holding window tokens count, so a comment or blank line added inside a copy changes nothing.
    for (const { d, s } of hits) {
      const set = result.get(d.path)[kind];
      for (let i = s; i < s + WINDOW; i++) set.add(d.lines[i]);
    }
    groups.push({ kind, spans: hits.map(({ d, s }) => ({ path: d.path, from: d.lines[s], to: d.lines[s + WINDOW - 1] })) });
  }
  for (const r of result.values()) for (const l of r.many) r.pair.delete(l);
  return { result, groups: mergeGroups(groups) };
}

function sameWindow(a, sa, b, sb) {
  for (let i = 0; i < WINDOW; i++) if (a.ids[sa + i] !== b.ids[sb + i]) return false;
  return true;
}

/** Sliding windows over one long clone yield one group per offset; fold them into one span set. */
function mergeGroups(groups) {
  const byKey = new Map();
  for (const g of groups) {
    const key = g.spans.map((s) => s.path).join('|');
    const list = byKey.get(key) ?? [];
    const hit = list.find((o) => o.spans.every((s, i) => g.spans[i].from <= s.to + 1 && g.spans[i].to >= s.from - 1));
    if (!hit) {
      list.push({ kind: g.kind, spans: g.spans.map((s) => ({ ...s })) });
      byKey.set(key, list);
      continue;
    }
    hit.spans.forEach((s, i) => {
      s.from = Math.min(s.from, g.spans[i].from);
      s.to = Math.max(s.to, g.spans[i].to);
    });
    if (g.kind === 'many') hit.kind = 'many';
  }
  return [...byKey.values()].flat();
}
