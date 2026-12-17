'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useHaptic } from './mobile/useHaptic';
import RoadmapReadySection from './RoadmapReadySection';
import RoadmapSectionHead from './RoadmapSectionHead';
import RoadmapPlannedTable from './RoadmapPlannedTable';
import RoadmapPartsList from './RoadmapPartsList';
import { ShippedGroups, ShippedIcon } from './RoadmapShippedGroups';
import { Chevron, PriorityGauge } from './RoadmapGlyphs';
import {
  priorityLabel,
  type RoadmapItem,
  type RoadmapPriority,
} from '../lib/roadmapFieldNotes';
import { GITHUB_MARK_PATH } from '../lib/githubStars';

const SHIPPED_BATCH = 10;
const MOBILE_PRIORITY_MS = 2000;

type RoadmapFieldNotesProps = {
  items: RoadmapItem[];
  nextVersion?: string | null;
  touchTooltips?: boolean;
  /** Desktop shows in-progress work in the page hero instead. */
  hideProgress?: boolean;
  /** Desktop closing row under the planned list. */
  suggestHref?: string;
};

function SuggestRow({ href }: { href: string }) {
  return (
    <div className="rf-roadmap-suggest">
      <div className="rf-roadmap-suggest-copy">
        <p className="rf-roadmap-suggest-title">something missing from the list?</p>
        <p className="rf-roadmap-suggest-note">post an idea or a request on GitHub Discussions</p>
      </div>
      <a href={href} className="rf-roadmap-cta no-underline" target="_blank" rel="noopener noreferrer">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d={GITHUB_MARK_PATH} />
        </svg>
        suggest a feature
      </a>
    </div>
  );
}

function useMobilePriorityFlash(mobile: boolean, onReveal?: () => void) {
  const [active, setActive] = useState(false);
  const timerRef = useRef<number>();

  const show = useCallback(() => {
    if (!mobile) return;
    window.clearTimeout(timerRef.current);
    setActive(true);
    timerRef.current = window.setTimeout(() => setActive(false), MOBILE_PRIORITY_MS);
  }, [mobile]);

  const reveal = useCallback(() => {
    if (!mobile) return;
    onReveal?.();
    show();
  }, [mobile, onReveal, show]);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  // `show` is for `.rf-m-*` hosts, whose haptic already fires from MobileShell on pointerdown.
  return { active, reveal, show };
}

function MetaSwap({
  area,
  priority,
  mobile,
  showPriority,
  areaClassName,
}: {
  area: string;
  priority: RoadmapPriority;
  mobile: boolean;
  showPriority: boolean;
  areaClassName: string;
}) {
  if (!mobile) {
    return <span className={areaClassName}>{area}</span>;
  }

  return (
    <span
      className={`rf-roadmap-meta-swap${showPriority ? ' is-priority' : ''}`}
      aria-live="polite"
    >
      <span className={areaClassName}>{area}</span>
      <span className={`rf-roadmap-priority-inline rf-roadmap-priority-inline--${priority}`}>
        {priorityLabel(priority)}
      </span>
    </span>
  );
}

function PlannedIcon() {
  return (
    <span className="rf-roadmap-planned-icon" aria-hidden="true">
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
        <circle
          cx="10"
          cy="10"
          r="8.5"
          stroke="#a3a3a3"
          strokeWidth="1.5"
          strokeDasharray="3.5 4.5"
          strokeLinecap="round"
          opacity="0.4"
        />
      </svg>
    </span>
  );
}

function ProgressRow({
  item,
  mobile,
  onPriorityReveal,
}: {
  item: RoadmapItem;
  mobile: boolean;
  onPriorityReveal: () => void;
}) {
  const { active, reveal, show } = useMobilePriorityFlash(mobile, onPriorityReveal);

  return (
    <li className="rf-roadmap-item rf-roadmap-item--progress">
      <PriorityGauge
        priority={item.priority}
        size={20}
        lead
        mobile={mobile}
        onMobileTap={reveal}
      />
      <div className="rf-roadmap-item-body">
        {mobile ? (
          <button
            type="button"
            className="rf-roadmap-item-title rf-roadmap-item-title--progress rf-roadmap-item-title--tappable rf-m-link"
            onClick={show}
          >
            {item.title}
          </button>
        ) : (
          <div className="rf-roadmap-item-title rf-roadmap-item-title--progress">{item.title}</div>
        )}
        <div className="rf-roadmap-item-meta">
          <MetaSwap
            area={item.area}
            priority={item.priority}
            mobile={mobile}
            showPriority={active}
            areaClassName="rf-roadmap-area rf-roadmap-area--progress"
          />
        </div>
      </div>
    </li>
  );
}

function PlannedRow({
  item,
  mobile,
  onPriorityReveal,
}: {
  item: RoadmapItem;
  mobile: boolean;
  onPriorityReveal: () => void;
}) {
  const { active, reveal, show } = useMobilePriorityFlash(mobile, onPriorityReveal);

  return (
    <li className="rf-roadmap-item rf-roadmap-item--planned">
      <PlannedIcon />
      <div className="rf-roadmap-item-body">
        {mobile ? (
          <button
            type="button"
            className="rf-roadmap-item-title rf-roadmap-item-title--planned rf-roadmap-item-title--tappable rf-m-link"
            onClick={show}
          >
            {item.title}
          </button>
        ) : (
          <div className="rf-roadmap-item-title rf-roadmap-item-title--planned">{item.title}</div>
        )}
        <div className="rf-roadmap-item-meta">
          <MetaSwap
            area={item.area}
            priority={item.priority}
            mobile={mobile}
            showPriority={active}
            areaClassName="rf-roadmap-area rf-roadmap-area--planned"
          />
          {mobile && (
            <PriorityGauge
              priority={item.priority}
              size={13}
              mobile={mobile}
              onMobileTap={reveal}
            />
          )}
        </div>
        {item.children?.length ? <RoadmapPartsList item={item} /> : null}
      </div>
    </li>
  );
}

function MobileShippedSection({ items }: { items: RoadmapItem[] }) {
  const [expanded, setExpanded] = useState(false);
  const [visibleCount, setVisibleCount] = useState(0);
  const [staggerFrom, setStaggerFrom] = useState(0);

  const toggleExpanded = () => {
    setExpanded((open) => {
      if (open) {
        setVisibleCount(0);
        return false;
      }
      setStaggerFrom(0);
      setVisibleCount(Math.min(SHIPPED_BATCH, items.length));
      return true;
    });
  };

  const loadMore = () => {
    setStaggerFrom(visibleCount);
    setVisibleCount((count) => Math.min(count + SHIPPED_BATCH, items.length));
  };

  const visibleItems = items.slice(0, visibleCount);
  const hasMore = expanded && visibleCount < items.length;

  return (
    <section className="rf-roadmap-shipped" aria-labelledby="status-shipped">
      <div className={`rf-roadmap-attached${hasMore ? ' has-foot' : ''}`}>
        <div className="rf-roadmap-attached-card rf-roadmap-shipped-card">
          <h2 id="status-shipped" className="rf-roadmap-shipped-card-h">
            <button
              type="button"
              className="rf-roadmap-shipped-toggle rf-m-btn"
              onClick={toggleExpanded}
              aria-expanded={expanded}
              aria-controls="roadmap-shipped-list"
            >
              <span className="rf-roadmap-shipped-toggle-copy">
                <span className="rf-roadmap-shipped-card-title">already shipped</span>
                <span className="rf-roadmap-shipped-card-meta">{items.length} features</span>
              </span>
              <Chevron open={expanded} size={18} />
            </button>
          </h2>
          <div
            className={`rf-roadmap-shipped-panel${expanded ? ' is-expanded' : ''}`}
            id="roadmap-shipped-list"
          >
            <div className="rf-roadmap-shipped-panel-inner">
              <ul className="rf-roadmap-grid rf-roadmap-grid--shipped">
                {visibleItems.map((item, index) => {
                  const staggerIndex = index >= staggerFrom ? index - staggerFrom : -1;
                  return (
                    <li
                      key={item.title}
                      className={`rf-roadmap-item rf-roadmap-item--shipped${staggerIndex >= 0 ? ' rf-roadmap-item--reveal' : ''}`}
                      style={
                        staggerIndex >= 0
                          ? ({ '--rf-shipped-i': staggerIndex } as React.CSSProperties)
                          : undefined
                      }
                    >
                      <ShippedIcon />
                      <span className="rf-roadmap-item-title rf-roadmap-item-title--shipped">
                        {item.title}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </div>
        {hasMore && (
          <button type="button" className="rf-roadmap-attached-foot rf-m-btn" onClick={loadMore}>
            <span>show {Math.min(SHIPPED_BATCH, items.length - visibleCount)} more</span>
            <Chevron open={false} />
          </button>
        )}
      </div>
    </section>
  );
}

export default function RoadmapFieldNotes({
  items,
  nextVersion = null,
  touchTooltips = false,
  hideProgress = false,
  suggestHref,
}: RoadmapFieldNotesProps) {
  const mobile = touchTooltips;
  const { select } = useHaptic();

  const progress = items.filter((item) => item.status === 'progress');
  const ready = items.filter((item) => item.status === 'unreleased');
  const planned = items.filter((item) => item.status === 'planned');
  const shipped = items.filter((item) => item.status === 'shipped');

  const hapticPriority = useCallback(() => select(), [select]);

  return (
    <div className="rf-roadmap-body">
      {progress.length > 0 && !hideProgress && (
        <section className="rf-roadmap-brewing" aria-labelledby="status-progress">
          <div className="rf-roadmap-section-head">
            <div className="rf-roadmap-eyebrow rf-roadmap-eyebrow--brewing">brewing now</div>
            <div className="rf-roadmap-heading-wrap">
              <h2 id="status-progress" className="rf-roadmap-heading rf-roadmap-heading--progress">
                {progress.length} being built right now
              </h2>
              <svg
                className="rf-roadmap-squiggle rf-roadmap-squiggle--section"
                viewBox="0 0 300 13"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M 0,6.5 Q 75,0 150,6.5 Q 225,13 300,6.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  fill="none"
                  strokeLinecap="round"
                  pathLength="320"
                  className="rf-roadmap-draw-line rf-roadmap-draw-line--section"
                />
              </svg>
            </div>
          </div>
          <ul className="rf-roadmap-grid rf-roadmap-grid--progress">
            {progress.map((item) => (
              <ProgressRow
                key={item.title}
                item={item}
                mobile={mobile}
                onPriorityReveal={hapticPriority}
              />
            ))}
          </ul>
        </section>
      )}

      {ready.length > 0 && <RoadmapReadySection items={ready} nextVersion={nextVersion} mobile={mobile} />}

      {planned.length > 0 && (
        <section className="rf-roadmap-horizon" aria-labelledby="status-planned">
          {mobile ? (
            <div className="rf-roadmap-section-head rf-roadmap-section-head--horizon">
              <div className="rf-roadmap-eyebrow rf-roadmap-eyebrow--horizon">on the horizon</div>
              <h2 id="status-planned" className="rf-roadmap-heading rf-roadmap-heading--planned">
                {planned.length} planned
              </h2>
            </div>
          ) : (
            <RoadmapSectionHead
              id="status-planned"
              title="planned after that"
              count={planned.length}
              tone="planned"
            />
          )}
          {mobile ? (
            <ul className="rf-roadmap-grid rf-roadmap-grid--planned">
              {planned.map((item) => (
                <PlannedRow
                  key={item.title}
                  item={item}
                  mobile={mobile}
                  onPriorityReveal={hapticPriority}
                />
              ))}
            </ul>
          ) : (
            <RoadmapPlannedTable items={planned} />
          )}
        </section>
      )}

      {suggestHref && !mobile && <SuggestRow href={suggestHref} />}

      {shipped.length > 0 &&
        (mobile ? <MobileShippedSection items={shipped} /> : <ShippedGroups items={shipped} />)}
    </div>
  );
}
