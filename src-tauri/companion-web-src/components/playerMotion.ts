/** Icon swap on toggles like loop: the old glyph twists out as the new one twists in. */
export const SWAP_ENTER = { opacity: 0, rotate: -20, scale: 0.8 };
export const SWAP_REST = { opacity: 1, rotate: 0, scale: 1 };
export const SWAP_EXIT = { opacity: 0, rotate: 20, scale: 0.8 };

/** Album art slides in from the side the track moved toward. */
export const ART_SLIDE = {
  enter: (dir: number) => ({ opacity: 0, x: `${dir * 24}%` }),
  center: { opacity: 1, x: "0%" },
  exit: (dir: number) => ({ opacity: 0, x: `${dir * -24}%` }),
};

/** Keeps a slide mounted but out of layout, so its image and effects survive a layout flip. */
export const hiddenStyle = (hidden: boolean) => (hidden ? { display: "none" } : undefined);
