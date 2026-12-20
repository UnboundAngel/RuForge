import { describe, expect, it } from 'vitest';
import { toReleaseChanges } from './releaseNotes';

describe('toReleaseChanges', () => {
  it('reads an area with an apostrophe', () => {
    for (const quote of ["'", '’']) {
      const [change] = toReleaseChanges([`What${quote}s new: shows only the big changes`], []);
      expect(change).toMatchObject({ area: `What${quote}s new`, text: 'shows only the big changes', kind: 'add' });
    }
  });

  it('leaves a plain sentence without an area', () => {
    const [change] = toReleaseChanges([], ['Downloads no longer stall at 99%']);
    expect(change).toMatchObject({ area: null, text: 'Downloads no longer stall at 99%', kind: 'fix' });
  });
});
