import RoadmapSectionHead from './RoadmapSectionHead';
import RoadmapPolls from './RoadmapPolls';
import { GITHUB_MARK_PATH } from '../lib/githubStars';
import './roadmapHaveASay.css';

/** Both ways visitors shape the plan sit together after it: the suggest link rides the head, the polls fill the body. */
export default function RoadmapHaveASay({ suggestHref }: { suggestHref?: string }) {
  const suggest = suggestHref && (
    <a href={suggestHref} className="rf-roadmap-ghost-cta rf-roadmap-say-suggest no-underline" target="_blank" rel="noopener noreferrer">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d={GITHUB_MARK_PATH} />
      </svg>
      suggest a feature
    </a>
  );
  return (
    <section className="rf-roadmap-say" aria-labelledby="status-say">
      <RoadmapSectionHead id="status-say" title="have a say" tone="say" aside={suggest} />
      <RoadmapPolls />
    </section>
  );
}
