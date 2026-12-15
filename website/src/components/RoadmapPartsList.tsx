'use client';

import { useState } from 'react';
import { Chevron, PriorityGauge } from './RoadmapGlyphs';
import { AREA_ICON } from './RoadmapReadySection';
import { RoadmapPartsTreeLine } from './RoadmapPartsTreeLine';
import { priorityLabel, type RoadmapItem } from '../lib/roadmapFieldNotes';
import './roadmapChildren.css';

export function partsPanelId(prefix: string, title: string): string {
  return `${prefix}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
}

/** The parts of a planned item: a tray under the parent, one soft gray line running down it that loops past each part. */
export function RoadmapPartsTray({
  parent,
  open,
  id,
}: {
  parent: RoadmapItem;
  open: boolean;
  id: string;
}) {
  const parts = parent.children ?? [];
  return (
    <div className={`rf-roadmap-shipped-panel${open ? ' is-expanded' : ''}`} id={id}>
      <div className="rf-roadmap-shipped-panel-inner">
        <div className={`rf-roadmap-parts-tray rf-roadmap-ready--${parent.area.toLowerCase()}`} inert={!open || undefined}>
          <RoadmapPartsTreeLine />
          <ul className="rf-roadmap-parts-list">
            {parts.map((part) => {
              const Icon = AREA_ICON[part.area];
              return (
                <li key={part.title} className="rf-roadmap-parts-row">
                  <span className="rf-roadmap-parts-title">{part.title}</span>
                  {/* Parts share the parent's area; only one that strays from it says so. */}
                  {part.area !== parent.area && (
                    <span className={`rf-roadmap-parts-area rf-roadmap-ready--${part.area.toLowerCase()}`}>
                      <Icon size={12} strokeWidth={2.4} aria-hidden="true" />
                      {part.area}
                    </span>
                  )}
                  <span className="rf-roadmap-parts-priority">
                    <PriorityGauge priority={part.priority} size={12} quiet />
                    <span className="sr-only">{priorityLabel(part.priority)} priority</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}

/** Mobile: the parts of a planned item, folded under it until tapped. */
export default function RoadmapPartsList({ item }: { item: RoadmapItem }) {
  const [open, setOpen] = useState(false);
  const panelId = partsPanelId('roadmap-m-parts', item.title);

  return (
    <div className="rf-roadmap-m-parts">
      <button
        type="button"
        className="rf-roadmap-m-parts-toggle rf-m-btn"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
      >
        {item.children?.length ?? 0} parts
        <Chevron open={open} size={13} />
      </button>
      <RoadmapPartsTray parent={item} open={open} id={panelId} />
    </div>
  );
}
