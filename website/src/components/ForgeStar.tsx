import type { CSSProperties } from 'react';
import { FORGE_STAR_LIT_FACETS, FORGE_STAR_SILHOUETTE } from '../lib/forgeStar';
import './forgeStar.css';

export default function ForgeStar({ size = 14 }: { size?: number }) {
  return (
    <svg className="rf-forge-star" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path className="rf-forge-star__shade" d={FORGE_STAR_SILHOUETTE} />
      {FORGE_STAR_LIT_FACETS.map((d) => (
        <path key={d} className="rf-forge-star__lit" d={d} />
      ))}
      {FORGE_STAR_LIT_FACETS.map((d, i) => (
        <path key={d} className="rf-forge-star__glint" d={d} style={{ '--i': i } as CSSProperties} />
      ))}
    </svg>
  );
}
