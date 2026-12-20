'use client';

import { useState, type ReactNode } from 'react';
import { Chevron } from './RoadmapGlyphs';
import { PartsTreeLine } from './PartsTreeLine';
import './partsTray.css';

export interface Part {
  key: string;
  title: ReactNode;
  /** Optional note after the title, like an area that differs from the parent's. */
  aside?: ReactNode;
  /** The right-hand column: a priority gauge on the roadmap, new or fixed on the changelog. */
  marker?: ReactNode;
  /** One level under the nearest part above that is not nested, on a line of its own branching off the main one. */
  nested?: boolean;
}

export function titleSlug(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function partsPanelId(prefix: string, title: string): string {
  return `${prefix}-${titleSlug(title)}`;
}

/** The parts of a parent row: a tray folded under it, one soft gray line running down it that loops past each part. */
export function PartsTray({ parts, open, id, className }: { parts: Part[]; open: boolean; id: string; className?: string }) {
  return (
    <div className={`rf-roadmap-shipped-panel${open ? ' is-expanded' : ''}`} id={id}>
      <div className="rf-roadmap-shipped-panel-inner">
        <div className={`rf-parts-tray${className ? ` ${className}` : ''}`} inert={!open || undefined}>
          <PartsTreeLine />
          <ul className="rf-parts-list">
            {parts.map((part) => (
              <li key={part.key} className={part.nested ? 'rf-parts-row rf-parts-row--nested' : 'rf-parts-row'}>
                <span className="rf-parts-title">{part.title}</span>
                {part.aside}
                {part.marker && <span className="rf-parts-marker">{part.marker}</span>}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export function PartsCount({ count, noun, open, size }: { count: number; noun: string; open: boolean; size?: number }) {
  return (
    <span className="rf-parts-count">
      {count} {noun}
      <Chevron open={open} size={size} />
    </span>
  );
}

/** A parent row that folds its parts open under it. Without a head it is just the count toggle (the mobile roadmap). */
export default function PartsGroup({
  head,
  parts,
  count = parts.length,
  id,
  noun = 'parts',
  defaultOpen = false,
  open: openProp,
  onToggle,
  compact = false,
  trayClassName,
  lead,
  below,
}: {
  head?: ReactNode;
  /** A control before the toggle on the same row; buttons cannot nest, so it sits beside the toggle rather than in it. */
  lead?: ReactNode;
  /** A panel between the row and the tray, like a bigger view the lead opens. */
  below?: ReactNode;
  parts: Part[];
  /** How many things the tray holds, when some parts only label the ones under them. */
  count?: number;
  id: string;
  noun?: string;
  defaultOpen?: boolean;
  /** Pass with onToggle when a list decides which groups stay open. */
  open?: boolean;
  onToggle?: () => void;
  compact?: boolean;
  trayClassName?: string;
}) {
  const [ownOpen, setOwnOpen] = useState(defaultOpen);
  const open = openProp ?? ownOpen;
  const toggle = (
    <button
      type="button"
      className={`rf-parts-toggle${head ? '' : ' rf-parts-toggle--bare'}${compact ? ' rf-m-btn' : ''}`}
      aria-expanded={open}
      aria-controls={id}
      onClick={onToggle ?? (() => setOwnOpen((o) => !o))}
    >
      {head && <span className="rf-parts-head">{head}</span>}
      <PartsCount count={count} noun={noun} open={open} size={compact ? 13 : 14} />
    </button>
  );
  return (
    <div className={`rf-parts-group${compact ? ' rf-parts-group--compact' : ''}`}>
      {lead ? (
        <div className="rf-parts-lead-row">
          {lead}
          {toggle}
        </div>
      ) : (
        toggle
      )}
      {below}
      <PartsTray parts={parts} open={open} id={id} className={trayClassName} />
    </div>
  );
}
