'use client';

import { useState } from 'react';
import { AREA_ICON } from './RoadmapReadySection';
import { Chevron } from './RoadmapGlyphs';
import { byPriorityThenTitle, type RoadmapItem } from '../lib/roadmapFieldNotes';

export function ShippedIcon() {
  return (
    <span className="rf-roadmap-shipped-icon" aria-hidden="true">
      <svg width="15" height="15" viewBox="0 0 20 20" fill="none">
        <circle cx="10" cy="10" r="9" fill="rgba(201,184,122,0.16)" />
        <path
          d="M6.5 10.5l2.5 2.5 5-5"
          stroke="rgba(201,184,122,0.75)"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

const SHIPPED_GROUP_PREVIEW = 4;

function ShippedGroupCard({ area, list }: { area: RoadmapItem['area']; list: RoadmapItem[] }) {
  const [open, setOpen] = useState(false);
  const Icon = AREA_ICON[area];
  const extra = list.length - SHIPPED_GROUP_PREVIEW;
  const shown = open || extra <= 0 ? list : list.slice(0, SHIPPED_GROUP_PREVIEW);
  const listId = `roadmap-shipped-${area.toLowerCase()}`;

  return (
    <div className={`rf-roadmap-attached rf-roadmap-ready--${area.toLowerCase()}${extra > 0 ? ' has-foot' : ''}`}>
      <div className="rf-roadmap-attached-card rf-roadmap-shipped-group">
        <div className="rf-roadmap-shipped-group-head">
          <span className="rf-roadmap-ready-chip">
            <Icon size={13} strokeWidth={2.4} aria-hidden="true" />
            {area}
          </span>
          <span className="rf-roadmap-shipped-group-count">{list.length}</span>
        </div>
        <ul className="rf-roadmap-shipped-group-list" id={listId}>
          {shown.map((item) => (
            <li key={item.title} className="rf-roadmap-shipped-group-item">
              <ShippedIcon />
              <span>{item.title}</span>
            </li>
          ))}
        </ul>
      </div>
      {extra > 0 && (
        <button
          type="button"
          className="rf-roadmap-attached-foot"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen((o) => !o)}
        >
          <span>{open ? 'show less' : `${extra} more`}</span>
          <Chevron open={open} />
        </button>
      )}
    </div>
  );
}

export function ShippedGroups({ items }: { items: RoadmapItem[] }) {
  const [open, setOpen] = useState(false);
  const groups = Object.entries(
    items.reduce<Record<string, RoadmapItem[]>>((acc, item) => {
      (acc[item.area] ??= []).push(item);
      return acc;
    }, {}),
  )
    .map(([area, list]) => ({
      area: area as RoadmapItem['area'],
      list: [...list].sort(byPriorityThenTitle),
    }))
    .sort((a, b) => b.list.length - a.list.length || a.area.localeCompare(b.area));

  return (
    <section className="rf-roadmap-shipped" aria-labelledby="status-shipped">
      <div className="rf-roadmap-attached">
        <div className="rf-roadmap-attached-card rf-roadmap-shipped-card">
          <h2 id="status-shipped" className="rf-roadmap-shipped-card-h">
            <button
              type="button"
              className="rf-roadmap-shipped-toggle"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              aria-controls="roadmap-shipped-list"
            >
              <span className="rf-roadmap-shipped-toggle-copy">
                <span className="rf-roadmap-shipped-card-title">already shipped</span>
                <span className="rf-roadmap-shipped-card-meta">{items.length} features</span>
              </span>
              <Chevron open={open} size={18} />
            </button>
          </h2>
          <div className={`rf-roadmap-shipped-panel${open ? ' is-expanded' : ''}`} id="roadmap-shipped-list">
            <div className="rf-roadmap-shipped-panel-inner">
              <div className="rf-roadmap-shipped-groups">
                {groups.map(({ area, list }) => (
                  <ShippedGroupCard key={area} area={area} list={list} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
