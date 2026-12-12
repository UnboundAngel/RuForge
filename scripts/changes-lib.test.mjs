import { describe, expect, it } from 'vitest';

import { isAppPath, splitLine, validateChange } from './changes-lib.mjs';

describe('change files', () => {
  it('accepts a minor addition with a fix', () => {
    expect(
      validateChange({
        bump: 'minor',
        added: ['Equalizer: pick a sound style in Settings > Playback'],
        fixed: ['Music: the expanded player no longer shows the old artist'],
      }),
    ).toEqual([]);
  });

  it('refuses lines users should never read', () => {
    const errors = validateChange({
      bump: 'patch',
      fixed: [
        'Music: crossfade works again.',
        'Music: fixed useMusicPlayback.ts',
        'Music: works \u2014 now',
        'skips faster',
      ],
    });
    expect(errors).toHaveLength(4);
  });

  it('needs a bump and at least one line', () => {
    expect(validateChange({ added: [] })).toEqual([
      'bump must be "minor" or "patch"',
      'has no added or fixed lines',
    ]);
    expect(validateChange({ bump: 'patch', added: ['A: b'], notes: 'x' })).toContain('unknown key "notes"');
  });

  it('counts app code, not tests or docs, as user-facing', () => {
    expect(isAppPath('src/components/music/MusicShell.tsx')).toBe(true);
    expect(isAppPath('src-tauri/src/commands/loudness/queue.rs')).toBe(true);
    expect(isAppPath('src/store/downloadQueueAutoSave.test.ts')).toBe(false);
    expect(isAppPath('src/explorer/AGENTS.md')).toBe(false);
    expect(isAppPath('scripts/changes.mjs')).toBe(false);
    expect(isAppPath('website/src/pages/index.astro')).toBe(false);
  });

  it('splits a line into area and text for the archive', () => {
    expect(splitLine('Volume leveling: skips stay quiet')).toEqual({ area: 'Volume leveling', text: 'skips stay quiet' });
  });
});
