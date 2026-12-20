import { titleSlug, type Part } from './PartsTray';

export interface ReleaseLine {
  key: string;
  html: string;
  kind: 'add' | 'fix';
  area: string | null;
}

/** Singular word slug, so "Remove a queued download" counts as naming Downloads. */
const wordSlug = (text: string) => `-${titleSlug(text).split('-').map((word) => word.replace(/s$/, '')).join('-')}-`;

const namesArea = (headline: string, area: string) => wordSlug(headline).includes(wordSlug(area));

const linePart = (line: ReleaseLine, nested: boolean): Part => ({
  key: line.key,
  nested,
  title: <span className="release-group__text" dangerouslySetInnerHTML={{ __html: line.html }} />,
  marker: <span className={`release-group__kind release-group__kind--${line.kind}`}>{line.kind === 'add' ? 'new' : 'fixed'}</span>,
});

/**
 * A group's lines as tray parts. A card that mixes areas makes each area a parent row with its lines nested under it, in first
 * appearance order. Lines with no area, or an area the headline already names, stay plain rows; a card of one area stays flat.
 */
export function releaseAreaParts(headline: string, lines: ReleaseLine[]): Part[] {
  const areas = new Set(lines.map((line) => line.area).filter(Boolean));
  const parentOf = (line: ReleaseLine) => (areas.size > 1 && line.area && !namesArea(headline, line.area) ? line.area : null);
  const parts: Part[] = [];
  const placed = new Set<string>();
  for (const line of lines) {
    const area = parentOf(line);
    if (!area) parts.push(linePart(line, false));
    else if (!placed.has(area)) {
      placed.add(area);
      parts.push({ key: `area-${area}`, title: <span className="release-group__area">{area}</span> });
      parts.push(...lines.filter((other) => parentOf(other) === area).map((other) => linePart(other, true)));
    }
  }
  return parts;
}
