/** Insets from the sheet's edges to the mini player card it collapses into. */
export type CardBox = { top: number; right: number; bottom: number; left: number };

// Moving, the sheet wears the display's own corners so dragging it down reads as the screen lifting away; at rest it is the screen.
export const SCREEN_RADIUS = 48;
const REST_CLIP = "inset(0px 0px 0px 0px round 0px)";
const TRAVEL_CLIP = `inset(0px 0px 0px 0px round ${SCREEN_RADIUS}px)`;
const CARD_RADIUS = 12;

export function toCardBox(card: DOMRect, sheet: HTMLElement): CardBox {
  return {
    top: card.top,
    right: sheet.offsetWidth - card.right,
    bottom: sheet.offsetHeight - card.bottom,
    left: card.left,
  };
}

/** Clip that shrinks the sheet onto the card as v goes 0 to 1. */
export function cardClip(b: CardBox | null, v: number): string {
  if (v <= 0) return REST_CLIP;
  if (!b) return TRAVEL_CLIP;
  const top = SCREEN_RADIUS + (CARD_RADIUS - SCREEN_RADIUS) * v;
  // Square bottom: the mini player's lower edge merges into the docked tab bar.
  const bottom = SCREEN_RADIUS * (1 - v);
  return `inset(${b.top * v}px ${b.right * v}px ${b.bottom * v}px ${b.left * v}px round ${top}px ${top}px ${bottom}px ${bottom}px)`;
}
