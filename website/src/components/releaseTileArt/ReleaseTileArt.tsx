import { releaseAreaIcon } from '../../lib/releaseAreaIcons';
import { titleSlug } from '../PartsTray';
import { tileArtName, tileArtSvg } from './tileArtSvgs';
import './tileArt.css';

/** Real screenshots for front end groups no drawing fits, named after the group's headline (`release-shots/<slug>.webp`). */
const SHOTS = import.meta.glob<string>('../../assets/release-shots/*.webp', { eager: true, import: 'default', query: '?url' });

const shotFor = (headline: string): string | undefined => SHOTS[`../../assets/release-shots/${titleSlug(headline)}.webp`];

/** A group's picture: front end groups get a mini UI of the part they touch (or a real shot when none fits), back end groups a quiet icon tile. */
export default function ReleaseTileArt({ headline, area, back }: { headline: string; area: string; back: boolean }) {
  if (back) {
    const Icon = releaseAreaIcon(area);
    return (
      <span className="rf-tile-glyph" aria-hidden="true">
        <Icon strokeWidth={2} />
      </span>
    );
  }
  const name = tileArtName(`${headline} ${area}`);
  const shot = name === 'generic' ? shotFor(headline) : undefined;
  return (
    <span className={shot ? 'rf-tile-art rf-tile-art--shot' : 'rf-tile-art'} aria-hidden="true">
      {shot ? (
        <img src={shot} alt="" loading="lazy" decoding="async" />
      ) : (
        <svg viewBox="0 0 120 68" dangerouslySetInnerHTML={{ __html: `<rect class="f" width="120" height="68"/>${tileArtSvg(name)}` }} />
      )}
    </span>
  );
}
