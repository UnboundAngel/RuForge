import { describe, expect, it } from 'vitest';

import { changeGroups, isAppPath, splitLine, validateChange } from '../../scripts/changes-lib.mjs';

const card = { headline: 'Equalizer presets', tag: 'look' };

describe('change files', () => {
  it('accepts a minor addition with a fix', () => {
    expect(
      validateChange({
        ...card,
        bump: 'minor',
        added: ['Equalizer: pick a sound style in Settings > Playback'],
        fixed: ['Music: the expanded player no longer shows the old artist'],
      }),
    ).toEqual([]);
  });

  it('refuses lines users should never read', () => {
    const errors = validateChange({
      ...card,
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
    expect(validateChange({ ...card, added: [] })).toEqual([
      'bump must be "minor" or "patch"',
      'has no added or fixed lines',
    ]);
    expect(validateChange({ ...card, bump: 'patch', added: ['A: b'], notes: 'x' })).toContain('unknown key "notes"');
  });

  it('needs a short headline and a look or under-the-hood tag', () => {
    expect(validateChange({ bump: 'patch', added: ['A: b'] })).toHaveLength(2);
    expect(validateChange({ headline: 'Presets.', tag: 'look', bump: 'patch', added: ['A: b'] })).toEqual(['headline ends with a period']);
    expect(validateChange({ headline: 'x'.repeat(49), tag: 'under-the-hood', bump: 'patch', added: ['A: b'] })).toHaveLength(1);
  });

  it('groups lines per change file, biggest first, and keeps edited lines under their area', () => {
    const changes = [
      { data: { headline: 'One fix', tag: 'under-the-hood', fixed: ['Music: fixed a thing'] } },
      { data: { headline: 'Two adds', tag: 'look', added: ['Library: one', 'Library: two'] } },
    ];
    const groups = changeGroups(changes, ['Library: one', 'Library: two', 'Player: reworded at release'], ['Music: fixed a thing']);
    expect(groups.map((g) => g.headline)).toEqual(['Two adds', 'One fix', 'Player']);
    expect(groups[2]).toEqual({ headline: 'Player', tag: 'look', additions: ['Player: reworded at release'], fixes: [] });
    expect(changeGroups(changes, [], [])).toEqual([]);
  });

  it('merges files that share a card and a tag into one card', () => {
    const changes = [
      { data: { headline: 'New views', card: 'Your Library sidebar', tag: 'look', added: ['Music: views'] } },
      { data: { headline: 'Bigger sort menu', card: 'Your Library sidebar', tag: 'look', fixed: ['Music: sort'] } },
      { data: { headline: 'Faster scan', card: 'Your Library sidebar', tag: 'under-the-hood', fixed: ['Music: scan'] } },
    ];
    const groups = changeGroups(changes, ['Music: views'], ['Music: sort', 'Music: scan']);
    expect(groups).toEqual([
      { headline: 'Your Library sidebar', tag: 'look', additions: ['Music: views'], fixes: ['Music: sort'] },
      { headline: 'Your Library sidebar', tag: 'under-the-hood', additions: [], fixes: ['Music: scan'] },
    ]);
    expect(validateChange({ headline: 'A', card: 'B.', tag: 'look', bump: 'patch', added: ['A: b'] })).toEqual(['card ends with a period']);
  });

  it('puts a line reworded at release on the card named after its area', () => {
    const changes = [{ data: { headline: 'Games', tag: 'look', added: ['Games: old wording'] } }];
    const groups = changeGroups(changes, ['Games: merged at release', 'Games: old wording'], []);
    expect(groups).toEqual([{ headline: 'Games', tag: 'look', additions: ['Games: merged at release', 'Games: old wording'], fixes: [] }]);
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
