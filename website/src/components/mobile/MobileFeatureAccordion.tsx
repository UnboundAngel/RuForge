import { useState } from 'react';

interface FeaturePoint {
  title: string;
  text: string;
}

interface FeatureItem {
  id: string;
  pill: string;
  headline: string;
  lede: string;
  points: FeaturePoint[];
  imageSrc: string;
  imageAlt: string;
  imagePosition?: string;
}

interface Props {
  features: FeatureItem[];
}

function FeatureCard({ feature, isOpen, onToggle }: { feature: FeatureItem; isOpen: boolean; onToggle: () => void }) {
  const detailsId = `m-feature-${feature.id}-details`;

  return (
    <button
      type="button"
      onClick={onToggle}
      className="rf-m-card relative w-full text-left rounded-3xl bg-rf-surface p-2 [--rf-ready-cut:var(--color-rf-bg)] [--rf-ready-r:14px]"
      aria-expanded={isOpen}
      aria-controls={detailsId}
    >
      <span className="rf-roadmap-ready-notch absolute top-0 right-0 z-[2] float-none m-0">
        <span className="rf-roadmap-ready-chip bg-rf-accent text-rf-bg">{feature.pill}</span>
      </span>

      <span className="block aspect-[16/10] overflow-hidden rounded-2xl bg-rf-raised">
        <img
          src={feature.imageSrc}
          alt={feature.imageAlt}
          className="block w-full h-full object-cover object-top"
          style={feature.imagePosition ? { objectPosition: feature.imagePosition } : undefined}
          loading="lazy"
          decoding="async"
          draggable={false}
        />
      </span>

      <span className="flex items-start justify-between gap-3 px-3 pt-4 pb-2">
        <span className="min-w-0">
          <span className="block font-display text-lg font-bold leading-tight text-rf-text">{feature.headline}</span>
          <span className="block mt-1.5 text-sm leading-relaxed text-rf-text-muted">{feature.lede}</span>
        </span>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`shrink-0 mt-1 text-rf-text-muted transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </span>

      <span
        id={detailsId}
        className="grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
        style={{ gridTemplateRows: isOpen ? '1fr' : '0fr' }}
        inert={!isOpen}
      >
        <span className="block overflow-hidden">
          <ul className="flex flex-col gap-3.5 px-3 pt-3 pb-3">
            {feature.points.map((point) => (
              <li key={point.title} className="flex flex-col gap-0.5">
                <span className="text-sm font-bold leading-snug text-rf-text">{point.title}</span>
                <span className="text-sm leading-snug text-rf-text-muted">{point.text}</span>
              </li>
            ))}
          </ul>
        </span>
      </span>
    </button>
  );
}

export default function MobileFeatureAccordion({ features }: Props) {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-3">
      {features.map((f) => (
        <FeatureCard
          key={f.id}
          feature={f}
          isOpen={openId === f.id}
          onToggle={() => setOpenId(openId === f.id ? null : f.id)}
        />
      ))}
    </div>
  );
}
