import { execFileSync } from 'node:child_process';
import { root, run } from './lib.mjs';

const UPCOMING = 'website/src/content/upcoming.json';

/** Regenerates the changelog's Coming next lines from the change files, before staging. */
export function refreshUpcoming() {
  execFileSync('node', ['scripts/changes.mjs', 'upcoming'], { cwd: root, stdio: 'inherit' });
}

/**
 * Publishes only the Coming next file to public, so the live changelog tracks unreleased work
 * without carrying any other unreleased website or app change with it.
 * A failure here never fails the push: sync already has the commit.
 */
export function publishUpcoming() {
  try {
    run(['fetch', 'public', 'main'], { stdio: ['ignore', 'pipe', 'pipe'] });
    try {
      run(['diff', '--quiet', 'public/main', 'sync/main', '--', UPCOMING]);
      return;
    } catch {
      // differs, so publish
    }
    execFileSync('node', ['scripts/publish-snapshot.mjs', '--only', UPCOMING, 'Website: coming next on the changelog'], {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, RUFORGE_PUBLISH: '1' },
    });
  } catch (err) {
    console.error(`coming next not published to public (sync push is fine): ${String(err?.message || err).split('\n')[0]}`);
  }
}
