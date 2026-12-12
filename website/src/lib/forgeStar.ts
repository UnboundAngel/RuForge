/**
 * Pinwheel-beveled star: every arm has its lit facet on the same rotational side, so the
 * shape is 5-fold symmetric and a 72deg turn lands on a frame identical to the start.
 */
export const FORGE_STAR_SILHOUETTE =
  'M12 1L14.82 8.12L22.46 8.6L16.57 13.48L18.47 20.9L12 16.8L5.53 20.9L7.44 13.48L1.54 8.6L9.18 8.12Z';

export const FORGE_STAR_LIT_FACETS = [
  'M12 12L9.18 8.12L12 1Z',
  'M12 12L14.82 8.12L22.46 8.6Z',
  'M12 12L16.57 13.48L18.47 20.9Z',
  'M12 12L12 16.8L5.53 20.9Z',
  'M12 12L7.44 13.48L1.54 8.6Z',
] as const;
