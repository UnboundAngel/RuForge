'use client';

import { PriorityGauge } from './RoadmapGlyphs';
import { AREA_ICON } from './RoadmapReadySection';
import PartsGroup, { partsPanelId, type Part } from './PartsTray';
import { priorityLabel, type RoadmapItem } from '../lib/roadmapFieldNotes';
import './roadmapChildren.css';

/** A planned item's parts as tray rows: the parent's area is implied, only a part that strays from it says so. */
export function roadmapParts(parent: RoadmapItem): Part[] {
  return (parent.children ?? []).map((part) => {
    const Icon = AREA_ICON[part.area];
    return {
      key: part.title,
      title: part.title,
      aside:
        part.area !== parent.area ? (
          <span className={`rf-roadmap-parts-area rf-roadmap-ready--${part.area.toLowerCase()}`}>
            <Icon size={12} strokeWidth={2.4} aria-hidden="true" />
            {part.area}
          </span>
        ) : undefined,
      marker: (
        <>
          <PriorityGauge priority={part.priority} size={12} quiet />
          <span className="sr-only">{priorityLabel(part.priority)} priority</span>
        </>
      ),
    };
  });
}

export function roadmapTrayClass(parent: RoadmapItem): string {
  return `rf-roadmap-ready--${parent.area.toLowerCase()}`;
}

/** Mobile: the parts of a planned item, folded under it until tapped. */
export default function RoadmapPartsList({ item }: { item: RoadmapItem }) {
  return (
    <div className="rf-roadmap-m-parts">
      <PartsGroup
        parts={roadmapParts(item)}
        id={partsPanelId('roadmap-m-parts', item.title)}
        trayClassName={roadmapTrayClass(item)}
        compact
      />
    </div>
  );
}
