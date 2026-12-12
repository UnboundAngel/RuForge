import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { GITHUB_MARK_PATH, formatStars, loadGithubStars } from '../../lib/githubStars';
import { SITE } from '../../lib/site';
import './downloadStarAsk.css';

export default function DownloadStarAsk() {
  const [stars, setStars] = useState<number | null>(null);

  useEffect(() => {
    let live = true;
    void loadGithubStars().then((n) => {
      if (live) setStars(n);
    });
    return () => {
      live = false;
    };
  }, []);

  return (
    <div className="rf-dl-star">
      <p className="rf-dl-star-note">if you end up liking it, a star on GitHub helps a ton</p>
      <a
        href={SITE.github}
        target="_blank"
        rel="noopener noreferrer"
        className="rf-dl-star-btn no-underline"
        aria-label={stars === null ? 'Star RuForge on GitHub' : `Star RuForge on GitHub, ${stars} stars`}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d={GITHUB_MARK_PATH} />
        </svg>
        Star on GitHub
        {stars !== null && (
          <span className="rf-dl-star-count">
            <Star size={12} aria-hidden />
            {formatStars(stars)}
          </span>
        )}
      </a>
    </div>
  );
}
