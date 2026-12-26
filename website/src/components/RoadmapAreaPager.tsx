'use client';

import { useEffect, useRef, useState, type TouchEvent } from 'react';
import { AREA_ICON } from './RoadmapReadySection';
import RoadmapPlannedTable from './RoadmapPlannedTable';
import { PRIORITY_RANK, type RoadmapItem } from '../lib/roadmapFieldNotes';
import './roadmapAreaPager.css';

type Page = { area: RoadmapItem['area']; items: RoadmapItem[] };

const SWIPE_MIN = 48;

/** Busiest areas first, so the first page a visitor lands on has the most to read. */
function pagesByArea(items: RoadmapItem[]): Page[] {
  const byArea = new Map<RoadmapItem['area'], RoadmapItem[]>();
  for (const item of items) byArea.set(item.area, [...(byArea.get(item.area) ?? []), item]);
  const top = (list: RoadmapItem[]) => Math.min(...list.map((i) => PRIORITY_RANK[i.priority]));
  return [...byArea]
    .map(([area, list]) => ({ area, items: list }))
    .sort((a, b) => b.items.length - a.items.length || top(a.items) - top(b.items) || a.area.localeCompare(b.area));
}

/** Phones: one table per area, flipped by its tab or a sideways swipe, so no row has to repeat its area. */
export default function RoadmapAreaPager({ items }: { items: RoadmapItem[] }) {
  const pages = pagesByArea(items);
  const [current, setCurrent] = useState(0);
  const [step, setStep] = useState<'forward' | 'back'>('forward');
  const strip = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const tab = strip.current?.children[current] as HTMLElement | undefined;
    if (!strip.current || !tab) return;
    const left = tab.offsetLeft - (strip.current.clientWidth - tab.offsetWidth) / 2;
    strip.current.scrollTo({ left, behavior: 'smooth' });
  }, [current]);

  const go = (next: number) => {
    if (next < 0 || next >= pages.length || next === current) return;
    setStep(next > current ? 'forward' : 'back');
    setCurrent(next);
  };

  const onTouchStart = (e: TouchEvent) => {
    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: TouchEvent) => {
    if (!touch.current) return;
    const dx = e.changedTouches[0].clientX - touch.current.x;
    const dy = e.changedTouches[0].clientY - touch.current.y;
    touch.current = null;
    if (Math.abs(dx) > SWIPE_MIN && Math.abs(dx) > Math.abs(dy) * 1.5) go(current + (dx < 0 ? 1 : -1));
  };

  const page = pages[current];
  if (!page) return null;

  return (
    <div className="rf-area-pager">
      <div ref={strip} role="tablist" aria-label="Planned features by area" className="rf-area-pager-tabs">
        {pages.map((p, i) => {
          const Icon = AREA_ICON[p.area];
          return (
            <button
              key={p.area}
              type="button"
              role="tab"
              id={`rf-area-tab-${p.area}`}
              aria-selected={i === current}
              aria-controls="rf-area-page"
              onClick={() => go(i)}
              className={`rf-area-pager-tab rf-roadmap-ready--${p.area.toLowerCase()}`}
            >
              <Icon size={15} strokeWidth={2.2} aria-hidden="true" />
              {p.area}
              <span className="rf-area-pager-count">{p.items.length}</span>
            </button>
          );
        })}
      </div>
      <div
        key={page.area}
        id="rf-area-page"
        role="tabpanel"
        aria-labelledby={`rf-area-tab-${page.area}`}
        className={`rf-area-pager-page rf-area-pager-page--${step}`}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <RoadmapPlannedTable items={page.items} compact />
      </div>
    </div>
  );
}
