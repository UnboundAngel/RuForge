const SUBJECT_MAX = 72;

const isBookkeeping = (file) => file === 'STATE.md' || file.startsWith('docs/agents/release/changes/');

function clip(text, max = SUBJECT_MAX) {
  const flat = text.replace(/\s+/g, ' ').trim().replace(/\.$/, '');
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 3);
  const space = cut.lastIndexOf(' ');
  return `${space > max / 2 ? cut.slice(0, space) : cut}...`;
}

/** `git diff --cached --numstat` rows as { file, changed }. Binary rows count as one line. */
export function parseNumstat(numstat) {
  return numstat
    .split(/\r?\n/)
    .filter(Boolean)
    .map((row) => {
      const [added, removed, ...path] = row.split('\t');
      const n = (v) => (v === '-' ? 1 : Number(v) || 0);
      return { file: path.join('\t'), changed: n(added) + n(removed) };
    });
}

function basename(file) {
  return file.replace(/^.*\//, '');
}

/** `lines` are the `Area: text` lines this commit's change files add; the first leads the subject. */
export function deriveCommitMessage({ numstat = [], lines = [], stat = '' }) {
  if (!numstat.length) return null;
  let subject;
  if (lines.length) {
    subject = clip(lines[0]);
  } else {
    const real = numstat.filter((r) => !isBookkeeping(r.file));
    const pool = real.length ? real : numstat;
    const ranked = [...pool].sort((a, b) => b.changed - a.changed).map((r) => basename(r.file));
    const phrase = (n) => {
      const rest = ranked.length - n;
      return `Update ${ranked.slice(0, n).join(', ')}${rest > 0 ? ` and ${rest} more` : ''}`;
    };
    let n = 1;
    while (n < Math.min(3, ranked.length) && phrase(n + 1).length <= SUBJECT_MAX) n += 1;
    subject = clip(phrase(n));
  }
  const body = [];
  if (lines.length > 1) body.push(...lines.map((l) => `- ${l.trim()}`), '');
  if (stat) body.push(stat);
  return (body.length ? `${subject}\n\n${body.join('\n')}` : subject).slice(0, 2000);
}
