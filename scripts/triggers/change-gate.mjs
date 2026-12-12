import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NONE_TRAILER, git, gitOr, isAppPath, isChangeFile, root, validateChange } from '../changes-lib.mjs';
import { isUnder, readPrivateOnlyPaths } from '../scheduled-lib.mjs';

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function newLines(file) {
  const now = parseJson(readFileSync(join(root, file), 'utf8')) ?? {};
  const before = parseJson(gitOr(['show', `HEAD:${file}`])) ?? {};
  const pick = (kind) => (now[kind] ?? []).filter((l) => !(before[kind] ?? []).includes(l));
  return { added: pick('added'), fixed: pick('fixed') };
}

/** `Area: text` lines that staged change files add, for the commit subject. */
export function stagedChangeLines() {
  const files = git(['diff', '--cached', '--name-only', '--diff-filter=ACMR']).split('\n').filter(isChangeFile);
  return files.flatMap((f) => {
    const { added, fixed } = newLines(f);
    return [...added, ...fixed];
  });
}

function shippedBefore(files) {
  if (!gitOr(['rev-parse', '--verify', 'public/main'])) return true;
  const priv = readPrivateOnlyPaths();
  const open = files.filter((f) => !isUnder(f, priv));
  if (!open.length) return true;
  return open.some((f) => gitOr(['cat-file', '-e', `public/main:${f}`], null) !== null);
}

/**
 * Every commit that changes app code carries what users will notice (a change file) or says
 * nothing will be noticed (`Changelog: none`), so release notes are compiled, never recalled.
 */
export function gateStaged({ none = '', fixShipped = false } = {}) {
  const staged = git(['diff', '--cached', '--name-only', '--diff-filter=ACMR']).split('\n').filter(Boolean);
  const changeFiles = staged.filter(isChangeFile);
  const errors = changeFiles.flatMap((f) =>
    validateChange(parseJson(readFileSync(join(root, f), 'utf8'))).map((e) => `${f}: ${e}`),
  );
  if (errors.length) return { ok: false, message: `${errors.join('\n')}\nFormat: AGENTS.md "Change files".` };

  const app = staged.filter(isAppPath);
  if (!app.length) return { ok: true };
  if (!changeFiles.length) {
    if (none) return { ok: true, trailer: `${NONE_TRAILER} (${none})` };
    return {
      ok: false,
      message:
        `This commit changes app code (${app.length} files, e.g. ${app[0]}) but has no change file.\n` +
        'Write docs/agents/release/changes/<short-name>.json (AGENTS.md "Change files"), or when users will notice nothing, rerun with --none "<why>".',
    };
  }

  const fixed = changeFiles.flatMap((f) => newLines(f).fixed);
  if (fixed.length && !fixShipped && !shippedBefore(app)) {
    return {
      ok: false,
      message:
        'Every file this commit changes is new since the last release, so the bug in these fixed lines never reached users:\n' +
        `${fixed.map((l) => `- ${l}`).join('\n')}\n` +
        "Fold it into the feature's change file instead, or rerun with --fix-shipped if the code moved and the bug did ship.",
    };
  }
  return { ok: true };
}
