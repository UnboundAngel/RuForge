'use client';

import { useState } from 'react';
import { Chevron } from './RoadmapGlyphs';
import { priorityLabel, type RoadmapItem } from '../lib/roadmapFieldNotes';
import './roadmapChildren.css';

/** Mobile: the parts of a planned item, folded under it until tapped. */
export default function RoadmapPartsList({ title, parts }: { title: string; parts: RoadmapItem[] }) {
  const [open, setOpen] = useState(false);
  const panelId = `roadmap-m-parts-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  return (
    <div className="rf-roadmap-m-parts">
      <button
        type="button"
        className="rf-roadmap-m-parts-toggle rf-m-btn"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
      >
        {parts.length} parts
        <Chevron open={open} size={13} />
      </button>
      <div className={`rf-roadmap-shipped-panel${open ? ' is-expanded' : ''}`} id={panelId}>
        <div className="rf-roadmap-shipped-panel-inner">
          <ul className="rf-roadmap-m-parts-list" inert={!open || undefined}>
            {parts.map((part) => (
              <li key={part.title} className="rf-roadmap-m-parts-row">
                <span className="rf-roadmap-m-parts-title">{part.title}</span>
                <span className="rf-roadmap-m-parts-meta">
                  {part.area}
                  <span className={`rf-roadmap-priority-inline rf-roadmap-priority-inline--${part.priority}`}>
                    {priorityLabel(part.priority)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
