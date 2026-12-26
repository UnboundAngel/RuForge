import { useRuforgeStore } from "@/store/ruforgeStore";
import { loadRecapData } from "./loadRecapData";
import { RECAP_YEAR } from "./note";
import { castCovers, type Cast } from "./prints/castCovers";
import { recapFixture } from "./recapFixture";
import { slidePlan } from "./slidePlan";
import type { RecapBundle, SlideId } from "./types";

export type Recap = {
  data: RecapBundle;
  plan: SlideId[];
  cast: Cast;
  /** Dev only: sample numbers for a profile without a year of its own. */
  sample: boolean;
};

let ready: Recap | null = null;
let job: Promise<Recap | null> | null = null;
let hurried = false;

/** Until someone is waiting on it, the work only takes idle time. */
const pause = () =>
  new Promise<void>((done) => {
    // WebKitGTK has no requestIdleCallback.
    if (hurried || !window.requestIdleCallback) setTimeout(done);
    else window.requestIdleCallback(() => done(), { timeout: 200 });
  });

const libraryLoaded = () =>
  new Promise<void>((done) => {
    if (useRuforgeStore.getState().libraryScanned) return done();
    const stop = useRuforgeStore.subscribe((s) => {
      if (!s.libraryScanned) return;
      stop();
      done();
    });
  });

async function build(): Promise<Recap | null> {
  await libraryLoaded();
  await pause();
  const real = await loadRecapData(RECAP_YEAR);
  const sample = import.meta.env.DEV && !slidePlan(real);
  const data = sample ? recapFixture(RECAP_YEAR) : real;
  const plan = slidePlan(data);
  if (!plan) return null;
  const [cast] = await Promise.all([
    castCovers(data, useRuforgeStore.getState().entries, pause),
    // Type is measured to fit, so the font has to be there first.
    document.fonts.load("40px Anton"),
  ]);
  return { data, plan, cast, sample };
}

export const readyRecap = () => ready;

/** The whole recap with its covers printed, made once and kept. Null when the year is too empty for one. */
export function loadRecap(now = false): Promise<Recap | null> {
  if (now) hurried = true;
  job ??= build()
    .then((recap) => (ready = recap))
    .finally(() => {
      if (!ready) job = null;
    });
  return job;
}
