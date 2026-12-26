'use client';

import { useState } from 'react';
import { X } from '../../../src/components/icons/blade/icons';
import PartsGroup from './PartsTray';
import { releaseAreaParts, type ReleaseLine } from './releaseAreaParts';
import ReleaseTileArt from './releaseTileArt/ReleaseTileArt';
import { releaseTextHtml, toReleaseChanges } from '../lib/releaseNotes';
import './releaseGroups.css';

export interface ReleaseGroupView {
  id: string;
  headline: string;
  /** The first line's area, which picks the group's art. */
  area: string;
  lines: ReleaseLine[];
}

/** The app's Version tab and the site's changelog build their cards the same way. */
export function releaseGroupView(group: { headline: string; additions: string[]; fixes: string[] }, id: string): ReleaseGroupView {
  const changes = toReleaseChanges(group.additions, group.fixes);
  return {
    id,
    headline: group.headline,
    area: changes[0]?.area ?? '',
    lines: changes.map((change, i) => ({ key: `${change.kind}-${i}`, kind: change.kind, area: change.area, html: releaseTextHtml(change.text) })),
  };
}

/** More open trays than this turns the lane back into a wall of text, so opening another folds the oldest. */
const MAX_OPEN = 2;

const toggleIn = (ids: string[], id: string, max = Infinity) =>
  ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id].slice(-max);

interface ArtProps {
  group: ReleaseGroupView;
  back: boolean;
  compact: boolean;
  open: boolean;
  onToggle: () => void;
}

/** The art that leads a group's row, and the bigger view of it that folds open under the row. */
function groupArt({ group, back, compact, open, onToggle }: ArtProps) {
  const art = <ReleaseTileArt headline={group.headline} area={group.area} back={back} />;
  const bigId = `${group.id}-art`;
  return {
    lead: (
      <button
        type="button"
        className={`rf-tile-peek${compact ? ' rf-m-btn' : ''}`}
        aria-expanded={open}
        aria-controls={bigId}
        aria-label={`${open ? 'Hide' : 'Show'} ${group.headline} bigger`}
        onClick={onToggle}
      >
        {art}
        <span className="rf-tile-peek__shut" aria-hidden="true">
          <X size={14} />
        </span>
      </button>
    ),
    below: (
      <div className={`rf-tile-big-wrap${open ? ' is-open' : ''}`} id={bigId}>
        <div>
          <div className="rf-tile-big" inert={!open || undefined}>
            {art}
          </div>
        </div>
      </div>
    ),
  };
}

/** One lane of a release: each group is a parent row, its lines the parts in the tray under it. The first starts open so a lane never loads as a bare list of titles. */
export default function ReleaseGroupList({
  groups,
  compact = false,
  dense = false,
  ruled = false,
  back = false,
}: {
  groups: ReleaseGroupView[];
  compact?: boolean;
  dense?: boolean;
  /** Groups split by hairlines inside one card instead of each being its own card. */
  ruled?: boolean;
  /** The back end lane: icon tiles instead of mini UI art. */
  back?: boolean;
}) {
  const [openIds, setOpenIds] = useState<string[]>(() => groups.slice(0, 1).map((group) => group.id));
  const [artIds, setArtIds] = useState<string[]>([]);
  return (
    <ul className={['release-groups', dense && 'release-groups--dense', ruled && 'release-groups--ruled'].filter(Boolean).join(' ')}>
      {groups.map((group) => (
        <li key={group.id} className="release-group" data-release-card>
          <PartsGroup
            id={group.id}
            noun={group.lines.length === 1 ? 'change' : 'changes'}
            open={openIds.includes(group.id)}
            onToggle={() => setOpenIds((ids) => toggleIn(ids, group.id, MAX_OPEN))}
            compact={compact}
            head={<span className="release-group__headline">{group.headline}</span>}
            {...groupArt({
              group,
              back,
              compact,
              open: artIds.includes(group.id),
              onToggle: () => setArtIds((ids) => toggleIn(ids, group.id)),
            })}
            count={group.lines.length}
            parts={releaseAreaParts(group.headline, group.lines)}
          />
        </li>
      ))}
    </ul>
  );
}
