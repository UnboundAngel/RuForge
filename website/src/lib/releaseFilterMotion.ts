const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
const EXIT = [
  { opacity: 1, transform: 'none' },
  { opacity: 0, transform: 'translateY(-6px)' },
];
const ENTER = [
  { opacity: 0, transform: 'translateY(8px)' },
  { opacity: 1, transform: 'none' },
];

/** Bumped per click so a quick second pick takes over instead of racing the first one's awaits. */
const runs = new WeakMap<HTMLElement, number>();

const settle = (animations: Animation[]) => Promise.all(animations.map((a) => a.finished.catch(() => undefined)));

/**
 * Shows the lanes the filter picks: leaving lanes fade and lift out, the list eases to its new height, then entering
 * cards fade up one after another. Under reduced motion it just swaps.
 */
export async function showReleaseLanes(list: HTMLElement, tag: string) {
  const run = (runs.get(list) ?? 0) + 1;
  runs.set(list, run);
  const lanes = [...list.querySelectorAll<HTMLElement>('[data-release-lane]')];
  const shows = (lane: HTMLElement) => tag === 'all' || lane.dataset.releaseLane === tag;
  list.getAnimations({ subtree: true }).forEach((a) => a.cancel());
  list.style.height = '';

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    lanes.forEach((lane) => (lane.hidden = !shows(lane)));
    return;
  }

  const leaving = lanes.filter((lane) => !lane.hidden && !shows(lane));
  const entering = lanes.filter((lane) => lane.hidden && shows(lane));
  const from = list.offsetHeight;
  list.style.height = `${from}px`;
  list.style.overflow = 'clip';

  await settle(leaving.map((lane) => lane.animate(EXIT, { duration: 160, easing: EASE, fill: 'forwards' })));
  if (runs.get(list) !== run) return;
  const staying = lanes.filter((lane) => !lane.hidden && shows(lane));
  const before = new Map(staying.map((lane) => [lane, lane.offsetTop]));
  leaving.forEach((lane) => {
    lane.hidden = true;
    lane.getAnimations().forEach((a) => a.cancel());
  });
  entering.forEach((lane) => (lane.hidden = false));
  const glide = staying.map((lane) =>
    lane.animate([{ transform: `translateY(${(before.get(lane) ?? 0) - lane.offsetTop}px)` }, { transform: 'none' }], { duration: 280, easing: EASE }),
  );

  list.style.height = '';
  const to = list.offsetHeight;
  list.style.height = `${from}px`;
  const grow = list.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 280, easing: EASE });
  const cards = entering.flatMap((lane) => [lane.querySelector<HTMLElement>('.release-lane__title'), ...lane.querySelectorAll<HTMLElement>('[data-release-card]')]);
  const enter = cards
    .filter((card): card is HTMLElement => card !== null)
    .map((card, i) => card.animate(ENTER, { duration: 240, delay: Math.min(i, 8) * 28, easing: EASE, fill: 'backwards' }));

  await settle([grow, ...glide, ...enter]);
  if (runs.get(list) !== run) return;
  list.style.height = '';
  list.style.overflow = '';
}
