'use client';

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

/** One lane of a release: each group is a parent row, its lines the parts in the tray under it. */
export default function ReleaseGroupList({
  groups,
  open,
  compact = false,
}: {
  groups: ReleaseGroupView[];
  open: boolean;
  compact?: boolean;
}) {
  return (
    <ul className="release-groups">
      {groups.map((group) => {
        const Icon = group.area ? releaseAreaIcon(group.area) : null;
        return (
          <li key={group.id} className="release-group" data-release-card>
            <PartsGroup
              id={group.id}
              noun={group.lines.length === 1 ? 'change' : 'changes'}
              defaultOpen={open}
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
