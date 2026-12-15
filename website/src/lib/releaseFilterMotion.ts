const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
const EXIT = [
  { opacity: 1, transform: 'none' },
  { opacity: 0, transform: 'translateY(-6px)' },
];
const ENTER = [
  { opacity: 0, transform: 'translateY(8px)' },
  { opacity: 1, transform: 'none' },
];
/** Freezes the trays' own open and close transitions while lanes swap, so cards keep their size. */
const FILTERING = 'is-release-filtering';

interface Run {
  id: number;
  animations: Animation[];
  exiting: Set<HTMLElement>;
}

/** Bumped per click so a quick second pick takes over instead of racing the first one's awaits. */
const runs = new WeakMap<HTMLElement, Run>();

const settle = (animations: Animation[]) => Promise.all(animations.map((a) => a.finished.catch(() => undefined)));

/** Stops only what the filter started; a tray the reader is opening keeps its own transition. */
function takeOver(list: HTMLElement): Run {
  const previous = runs.get(list);
  previous?.animations.forEach((a) => a.cancel());
  const run: Run = { id: (previous?.id ?? 0) + 1, animations: [], exiting: new Set() };
  runs.set(list, run);
  return run;
}

function finish(list: HTMLElement) {
  list.style.height = '';
  list.classList.remove(FILTERING);
}

/**
 * Shows the lanes the filter picks: leaving lanes fade and lift out, the list eases to its new height, then entering
 * cards fade up one after another at their final size. Under reduced motion it just swaps.
 */
export async function showReleaseLanes(list: HTMLElement, tag: string) {
  // Read before cancelling, so a second click eases on from where the first left the height.
  const from = list.getBoundingClientRect().height;
  const wasExiting = runs.get(list)?.exiting ?? new Set<HTMLElement>();
  const run = takeOver(list);
  const lanes = [...list.querySelectorAll<HTMLElement>('[data-release-lane]')];
  const shows = (lane: HTMLElement) => tag === 'all' || lane.dataset.releaseLane === tag;

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    lanes.forEach((lane) => (lane.hidden = !shows(lane)));
    finish(list);
    return;
  }

  list.classList.add(FILTERING);
  list.style.height = `${from}px`;
  const track = (a: Animation) => {
    run.animations.push(a);
    return a;
  };

  // Lanes a quick re-pick caught halfway out stay invisible: they leave at once or come back in, never pop to full.
  const held = [...wasExiting].filter((lane) => !lane.hidden);
  const holds = held.map((lane) => track(lane.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: 'forwards' })));
  const leaving = lanes.filter((lane) => !lane.hidden && !shows(lane) && !wasExiting.has(lane));
  [...leaving, ...held.filter((lane) => !shows(lane))].forEach((lane) => run.exiting.add(lane));
  await settle(leaving.map((lane) => track(lane.animate(EXIT, { duration: 160, easing: EASE, fill: 'forwards' }))));
  if (runs.get(list) !== run) return;

  const gone = [...run.exiting];
  const entering = lanes.filter((lane) => shows(lane) && (lane.hidden || held.includes(lane)));
  const staying = lanes.filter((lane) => !lane.hidden && shows(lane) && !entering.includes(lane));
  const before = new Map(staying.map((lane) => [lane, lane.offsetTop]));
  gone.forEach((lane) => (lane.hidden = true));
  entering.forEach((lane) => (lane.hidden = false));
  run.exiting.clear();

  list.style.height = '';
  const to = list.offsetHeight;
  // Growing opens the space at once: an easing height lets the new cards spill over the release below it.
  const grow = to < from ? track(list.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 280, easing: EASE })) : null;
  if (grow) list.style.height = `${from}px`;
  const glide = staying.map((lane) =>
    track(lane.animate([{ transform: `translateY(${(before.get(lane) ?? 0) - lane.offsetTop}px)` }, { transform: 'none' }], { duration: 280, easing: EASE })),
  );
  const cards = entering.flatMap((lane) => [lane.querySelector<HTMLElement>('.release-lane__title'), ...lane.querySelectorAll<HTMLElement>('[data-release-card]')]);
  const enter = cards
    .filter((card): card is HTMLElement => card !== null)
    .map((card, i) => track(card.animate(ENTER, { duration: 240, delay: Math.min(i, 8) * 28, easing: EASE, fill: 'backwards' })));
  holds.forEach((a) => a.cancel());
  gone.forEach((lane) => lane.getAnimations().forEach((a) => a.cancel()));

  await settle([...(grow ? [grow] : []), ...glide, ...enter]);
  if (runs.get(list) !== run) return;
  finish(list);
}
