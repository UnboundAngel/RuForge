import { isValidElement } from 'react';
import { describe, expect, it } from 'vitest';
import { releaseAreaParts } from './releaseAreaParts';
import { releaseGroupView } from './ReleaseGroupList';
import { partsTreeLines, partsTreePath } from './PartsTreeLine';

/** Each part as "Area" for a parent row, "  text" for a nested line, "text" for a plain one. */
function outline(headline: string, additions: string[], fixes: string[] = []): string[] {
  const view = releaseGroupView({ headline, additions, fixes }, 'id');
  return releaseAreaParts(headline, view.lines).map((part) => {
    if (!isValidElement<{ children?: string; dangerouslySetInnerHTML?: { __html: string } }>(part.title)) return '';
    const { children, dangerouslySetInnerHTML } = part.title.props;
    return part.marker ? `${part.nested ? '  ' : ''}${dangerouslySetInnerHTML?.__html}` : `${children}`;
  });
}

describe('release notes parts by area', () => {
  it('nests each area once in first-seen order, lines kept in order, fixes included', () => {
    expect(outline('Small visual fixes', ['Menus: one', 'Icons: two', 'Menus: three'], ['Icons: four'])).toEqual([
      'Menus',
      '  one',
      '  three',
      'Icons',
      '  two',
      '  four',
    ]);
  });

  it('keeps a card of one area flat', () => {
    expect(outline('Tags', ['Library: a', 'Library: b'])).toEqual(['a', 'b']);
  });

  it('never repeats an area the headline names, plural or not', () => {
    expect(outline('Title bar and tooltips', ['Title bar: one', 'Explorer: two'])).toEqual(['one', 'Explorer', '  two']);
    expect(outline("What's new keeps to the big things", ["What's new: shows only the big changes"])).toEqual(['shows only the big changes']);
  });

  it('keeps lines with no area as plain rows', () => {
    expect(outline('Mixed', ['Just a line', 'Menus: a', 'Icons: b'])).toEqual(['Just a line', 'Menus', '  a', 'Icons', '  b']);
  });
});

describe('parts tree line', () => {
  it('draws a list with nothing nested exactly as before', () => {
    const ys = [20, 60, 100, 140];
    expect(partsTreeLines(ys.map((y) => ({ y, x: 46, indent: 0, tail: y })))).toEqual({ trunk: partsTreePath(ys), branches: '' });
  });

  it('hangs a branch under the parent label with a loop beside each nested part and one arrow into the last', () => {
    const { trunk, branches } = partsTreeLines([
      { y: 20, x: 46, indent: 0, tail: 20 },
      { y: 60, x: 82, indent: 36, tail: 85 },
      { y: 100, x: 82, indent: 36, tail: 125 },
      { y: 140, x: 46, indent: 0, tail: 140 },
    ]);
    expect(trunk).toBe(partsTreePath([20, 140]));
    expect(branches.startsWith(' M50 36 C')).toBe(true);
    // Each loop turns at its right edge level with the part's first line.
    expect(branches.match(/ 72 (60|100) C72 /g)).toHaveLength(2);
    expect(branches.match(/ M/g)).toHaveLength(2);
    expect(branches).toMatch(/ 65 125 L72 125 M64.5 117.5 L72 125 L64.5 132.5$/);
  });

  it('gives a lone nested part a tick, a loop and the arrow', () => {
    const { branches } = partsTreeLines([
      { y: 20, x: 46, indent: 0, tail: 20 },
      { y: 60, x: 82, indent: 36, tail: 82.5 },
    ]);
    expect(branches.match(/ 72 60 C72 /g)).toHaveLength(1);
    expect(branches).toMatch(/ 65 82.5 L72 82.5 M64.5 75 L72 82.5 L64.5 90$/);
  });

  it('runs straight into the arrow at a one-line last part, with no loop beside it', () => {
    const lone = partsTreeLines([
      { y: 20, x: 46, indent: 0, tail: 20 },
      { y: 60, x: 86, indent: 40, tail: 60 },
    ]).branches;
    expect(lone).not.toMatch(/ C72 /);
    expect(lone).toMatch(/^ M50 36 C[^C]+ 65 60 L72 60 M64.5 52.5 L72 60 L64.5 67.5$/);
    const after = partsTreeLines([
      { y: 20, x: 46, indent: 0, tail: 20 },
      { y: 60, x: 86, indent: 40, tail: 85 },
      { y: 120, x: 86, indent: 40, tail: 120 },
    ]).branches;
    expect(after.match(/ C72 /g)).toHaveLength(1);
    expect(after).not.toMatch(/ 72 120 C72 /);
    expect(after).toMatch(/ 65 120 L72 120 M64.5 112.5 L72 120 L64.5 127.5$/);
  });
});
