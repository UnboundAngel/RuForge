'use client';

import { useState } from 'react';
import { AREA_ICON } from './RoadmapReadySection';
import { Chevron, PriorityGauge } from './RoadmapGlyphs';
import { PRIORITY_RANK, priorityLabel, type RoadmapItem } from '../lib/roadmapFieldNotes';
import './roadmapChildren.css';

type PlannedSort = 'priority' | 'area';

function SortHeader({
  label,
  column,
  sort,
  reversed,
  onSort,
}: {
  label: string;
  column: PlannedSort;
  sort: PlannedSort;
  reversed: boolean;
  onSort: (column: PlannedSort) => void;
}) {
  const active = sort === column;
  return (
    <th
      scope="col"
      aria-sort={active ? (reversed ? 'descending' : 'ascending') : 'none'}
      className="rf-roadmap-table-th"
    >
      <button
        type="button"
        className={`rf-roadmap-table-sort${active ? ' is-active' : ''}`}
        onClick={() => onSort(column)}
      >
        {label}
        <svg
          className={`rf-roadmap-table-arrow${active && reversed ? ' is-reversed' : ''}`}
          width="10"
          height="10"
          viewBox="0 0 10 10"
          fill="none"
          aria-hidden="true"
        >
          <path d="M2.5 4l2.5 2.5L7.5 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </th>
  );
}

function AreaChip({ area }: { area: RoadmapItem['area'] }) {
  const Icon = AREA_ICON[area];
  return (
    <span className="rf-roadmap-ready-chip">
      <Icon size={13} strokeWidth={2.4} aria-hidden="true" />
      {area}
    </span>
  );
}

function PriorityCell({ item }: { item: RoadmapItem }) {
  return (
    <>
      <PriorityGauge priority={item.priority} size={15} quiet />
      {priorityLabel(item.priority)}
    </>
  );
}

function slug(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function PlannedParentRows({ item }: { item: RoadmapItem }) {
  const [open, setOpen] = useState(false);
  const parts = item.children ?? [];
  const panelId = `roadmap-parts-${slug(item.title)}`;

  return (
    <>
      <tr className="rf-roadmap-table-row has-parts">
        <td className="rf-roadmap-table-title">
          <button
            type="button"
            className="rf-roadmap-parts-toggle"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((o) => !o)}
          >
            <span>{item.title}</span>
            <span className="rf-roadmap-parts-count">
              {parts.length} parts
              <Chevron open={open} />
            </span>
          </button>
        </td>
        <td className={`rf-roadmap-table-area rf-roadmap-ready--${item.area.toLowerCase()}`}>
          <AreaChip area={item.area} />
        </td>
        <td className={`rf-roadmap-table-priority rf-roadmap-table-priority--${item.priority}`}>
          <PriorityCell item={item} />
        </td>
      </tr>
      <tr className="rf-roadmap-table-parts">
        <td colSpan={3}>
          <div className={`rf-roadmap-shipped-panel${open ? ' is-expanded' : ''}`} id={panelId}>
            <div className="rf-roadmap-shipped-panel-inner">
              <ul className="rf-roadmap-parts-list" inert={!open || undefined}>
                {parts.map((part) => (
                  <li key={part.title} className="rf-roadmap-parts-row">
                    <span className="rf-roadmap-parts-title">{part.title}</span>
                    <span className={`rf-roadmap-parts-area rf-roadmap-ready--${part.area.toLowerCase()}`}>
                      <AreaChip area={part.area} />
                    </span>
                    <span className={`rf-roadmap-table-priority rf-roadmap-parts-priority rf-roadmap-table-priority--${part.priority}`}>
                      <PriorityCell item={part} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </td>
      </tr>
    </>
  );
}

export default function RoadmapPlannedTable({ items }: { items: RoadmapItem[] }) {
  const [sort, setSort] = useState<PlannedSort>('priority');
  const [reversed, setReversed] = useState(false);

  const onSort = (column: PlannedSort) => {
    if (column === sort) {
      setReversed((r) => !r);
    } else {
      setSort(column);
      setReversed(false);
    }
  };

  const rows = [...items].sort((a, b) => {
    const byPriority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    const byArea = a.area.localeCompare(b.area);
    const primary = sort === 'priority' ? byPriority : byArea;
    const secondary = sort === 'priority' ? byArea : byPriority;
    return (reversed ? -primary : primary) || secondary || a.title.localeCompare(b.title);
  });

  return (
    <table className="rf-roadmap-table">
      <thead>
        <tr>
          <th scope="col" className="rf-roadmap-table-th">
            <span className="rf-roadmap-table-label">feature</span>
          </th>
          <SortHeader label="area" column="area" sort={sort} reversed={reversed} onSort={onSort} />
          <SortHeader label="priority" column="priority" sort={sort} reversed={reversed} onSort={onSort} />
        </tr>
      </thead>
      <tbody>
        {rows.map((item) =>
          item.children?.length ? (
            <PlannedParentRows key={item.title} item={item} />
          ) : (
            <tr key={item.title} className="rf-roadmap-table-row">
              <td className="rf-roadmap-table-title">{item.title}</td>
              <td className={`rf-roadmap-table-area rf-roadmap-ready--${item.area.toLowerCase()}`}>
                <AreaChip area={item.area} />
              </td>
              <td className={`rf-roadmap-table-priority rf-roadmap-table-priority--${item.priority}`}>
                <PriorityCell item={item} />
              </td>
            </tr>
          ),
        )}
      </tbody>
    </table>
  );
}
