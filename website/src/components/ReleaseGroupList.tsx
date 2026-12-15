'use client';

import { useState } from 'react';
import PartsGroup from './PartsTray';
import { releaseAreaIcon } from '../lib/releaseAreaIcons';
import './releaseGroups.css';

export interface ReleaseGroupView {
  id: string;
  headline: string;
  /** The first line's area, which names the group's icon. */
  area: string;
  lines: { key: string; html: string; kind: 'add' | 'fix' }[];
}

/** More open trays than this turns the lane back into a wall of text, so opening another folds the oldest. */
const MAX_OPEN = 2;

/** One lane of a release: each group is a parent row, its lines the parts in the tray under it. The first starts open so a lane never loads as a bare list of titles. */
export default function ReleaseGroupList({
  groups,
  compact = false,
  dense = false,
  ruled = false,
}: {
  groups: ReleaseGroupView[];
  compact?: boolean;
  dense?: boolean;
  /** Groups split by hairlines inside one card instead of each being its own card. */
  ruled?: boolean;
}) {
  const [openIds, setOpenIds] = useState<string[]>(() => groups.slice(0, 1).map((group) => group.id));
  const toggle = (id: string) =>
    setOpenIds((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id].slice(-MAX_OPEN)));
  return (
    <ul className={['release-groups', dense && 'release-groups--dense', ruled && 'release-groups--ruled'].filter(Boolean).join(' ')}>
      {groups.map((group) => {
        const Icon = group.area ? releaseAreaIcon(group.area) : null;
        return (
          <li key={group.id} className="release-group" data-release-card>
            <PartsGroup
              id={group.id}
              noun={group.lines.length === 1 ? 'change' : 'changes'}
              open={openIds.includes(group.id)}
              onToggle={() => toggle(group.id)}
              compact={compact}
              head={
                <span className="release-group__headline">
                  {Icon && <Icon size={16} strokeWidth={2.3} aria-hidden="true" />}
                  {group.headline}
                </span>
              }
              parts={group.lines.map((line) => ({
                key: line.key,
                title: <span className="release-group__text" dangerouslySetInnerHTML={{ __html: line.html }} />,
                marker: <span className={`release-group__kind release-group__kind--${line.kind}`}>{line.kind === 'add' ? 'new' : 'fixed'}</span>,
              }))}
            />
          </li>
        );
      })}
    </ul>
  );
}
