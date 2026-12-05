import { priorityArcDasharray, priorityLabel, type RoadmapPriority } from '../lib/roadmapFieldNotes';

export function Chevron({ open, size = 14 }: { open: boolean; size?: number }) {
  return (
    <svg
      className={`rf-roadmap-attached-chevron${open ? ' is-open' : ''}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

export function PriorityGauge({
  priority,
  size = 15,
  lead = false,
  mobile = false,
  quiet = false,
  onMobileTap,
}: {
  priority: RoadmapPriority;
  size?: number;
  lead?: boolean;
  mobile?: boolean;
  /** Decorative next to a written label: no tooltip, no focus stop. */
  quiet?: boolean;
  onMobileTap?: () => void;
}) {
  const label = priorityLabel(priority);
  const arcDA = priorityArcDasharray(priority);

  const handleClick = (event: React.MouseEvent) => {
    if (!mobile || !onMobileTap) return;
    event.stopPropagation();
    onMobileTap();
  };

  return (
    <span
      className={`rf-roadmap-priority-trig rf-roadmap-priority-trig--${priority}${lead ? ' rf-roadmap-priority-trig--lead' : ''}${mobile ? ' rf-roadmap-priority-trig--mobile' : ''}`}
      tabIndex={mobile || quiet ? undefined : 0}
      role={quiet ? undefined : 'img'}
      aria-label={quiet ? undefined : `Priority: ${label}`}
      aria-hidden={quiet || undefined}
      onClick={handleClick}
    >
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <circle
          className="rf-roadmap-priority-track"
          cx="8"
          cy="8"
          r="5.5"
          stroke="currentColor"
          strokeWidth="2"
        />
        <circle
          className="rf-roadmap-priority-arc"
          cx="8"
          cy="8"
          r="5.5"
          stroke="currentColor"
          strokeWidth="2"
          strokeDasharray={arcDA}
          strokeDashoffset="-8.6"
          strokeLinecap="round"
        />
      </svg>
      {!mobile && !quiet && (
        <span className="rf-roadmap-priority-tt" role="tooltip">
          {label} priority
        </span>
      )}
    </span>
  );
}
