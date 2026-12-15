import { releaseAreaIcon } from '../../lib/releaseAreaIcons';
import { tileArtSvg } from './tileArtSvgs';
import './tileArt.css';

/** A group's picture: front end groups get a mini UI of the part they touch, back end groups a quiet icon tile. */
export default function ReleaseTileArt({ headline, area, back }: { headline: string; area: string; back: boolean }) {
  if (back) {
    const Icon = releaseAreaIcon(area);
    return (
      <span className="rf-tile-glyph" aria-hidden="true">
        <Icon strokeWidth={2} />
      </span>
    );
  }
  return (
    <span className="rf-tile-art" aria-hidden="true">
      <svg viewBox="0 0 120 68" dangerouslySetInnerHTML={{ __html: `<rect class="f" width="120" height="68"/>${tileArtSvg(`${headline} ${area}`)}` }} />
    </span>
  );
}
