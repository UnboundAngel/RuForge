/**
 * Refuses merging or rebasing public into sync: public only holds snapshot commits built from sync.
 * Invoked by .githooks/pre-merge-commit and pre-commit (no args; read MERGE_HEAD) and .githooks/pre-rebase (argv: upstream).
 */
import { execFileSync } from 'node:child_process';
import { failWith, useHints } from './agent-hint.mjs';

function git(args) {
  try {
    return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

function isAncestor(commit, ref) {
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', commit, ref], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** True when `incoming` came from public: reachable from a public ref and not already part of sync/main. */
function comesFromPublic(incoming) {
  if (!incoming) return false;
  const publicRefs = (git(['for-each-ref', '--format=%(refname)', 'refs/remotes/public/']) || '').split('\n').filter(Boolean);
  if (!publicRefs.some((ref) => isAncestor(incoming, ref))) return false;
  return !(git(['rev-parse', '--verify', '-q', 'refs/remotes/sync/main']) && isAncestor(incoming, 'refs/remotes/sync/main'));
}

const upstream = process.argv[2];
const incoming = upstream ? git(['rev-parse', '--verify', '-q', `${upstream}^{commit}`]) : git(['rev-parse', '--verify', '-q', 'MERGE_HEAD']);

// Silent when allowed: this runs inside every merge and rebase, including the push triggers' own.
if (comesFromPublic(incoming)) {
  useHints();
  failWith(
    'Refused: public is downstream of sync and holds only snapshot commits, so it never merges or rebases into sync.',
    'Nothing changed; run `git merge --abort` if a merge is open, and pull from sync instead: `git pull --rebase sync main`.',
  );
}
