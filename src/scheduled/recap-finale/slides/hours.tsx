import { formatDurationShort } from "../formatRecap";
import { TILES } from "../prints/castCovers";
import { seat, type Spot } from "../stage/geometry";
import { Fit } from "../stage/Fit";
import { monthShort, type SlideMaker } from "./slide";

/** Bars start at `start`, which puts the window right of the headline. */
const WINDOWS = [
  { hours: [22, 23, 0, 1, 2, 3, 4], start: 6, headline: ["Up past", "midnight"] },
  { hours: [5, 6, 7, 8, 9, 10], start: 12, headline: ["Mostly", "mornings"] },
  { hours: [11, 12, 13, 14, 15, 16], start: 18, headline: ["Mostly", "daytime"] },
  { hours: [17, 18, 19, 20, 21, 22, 23], start: 0, headline: ["Mostly", "evenings"] },
];
const LABELS: Record<number, string> = { 0: "Midnight", 6: "6 AM", 12: "Noon", 18: "6 PM" };
const PITCH = 49.4;
/** Columns under the headline, and how tall they may grow. */
const LOW_COLUMNS = 13;
const LOW = 5;
const TALL = 9;

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

function busiest(perHour: number[]) {
  const mean = (w: (typeof WINDOWS)[number]) => sum(w.hours.map((h) => perHour[h])) / w.hours.length;
  const best = WINDOWS.reduce((a, b) => (mean(b) > mean(a) ? b : a));
  const afterMidnight = sum(perHour.slice(0, 5));
  // 10 PM alone does not make anyone a night owl.
  return best === WINDOWS[0] && afterMidnight < sum(perHour) * 0.1 ? WINDOWS[3] : best;
}

/** Covers per column, small enough to stay clear of the headline and within the tiles there are. */
function columns(perHour: number[], start: number): number[] {
  const turned = perHour.map((_, i) => perHour[(i + start) % 24]);
  const scale = (k: number) => turned.map((v) => (v > 0 ? Math.max(1, Math.round(v * k)) : 0));
  const peak = (list: number[]) => Math.max(1, ...list);
  let k = Math.min(TALL / peak(turned), LOW / peak(turned.slice(0, LOW_COLUMNS)), TILES / sum(turned));
  while (sum(scale(k)) > TILES) k *= 0.95;
  return scale(k);
}

export const hours: SlideMaker = ({ data, since }) => {
  const perHour = Array.from({ length: 24 }, (_, h) => sum(data.clock.cells.map((day) => day[h]?.value ?? 0)));
  const clock = sum(perHour) > 0 ? busiest(perHour) : null;
  const binge = data.binge && {
    time: formatDurationShort(data.binge.seconds),
    day: `${monthShort(new Date(data.binge.startedAt).getMonth())} ${new Date(data.binge.startedAt).getDate()}`,
  };

  if (!clock) {
    return {
      ground: "red",
      spots: seat(Array.from({ length: 48 }, (_, n) => ({ x: 48 + (n % 24) * PITCH, y: 676 - Math.floor(n / 24) * PITCH, s: 48 }))),
      body: (
        <>
          <div className="rp-txt rp-paper left-[46px] top-[60px]"><Fit width={1184} max={300}>Longest binge</Fit></div>
          <div className="rp-txt rp-ink left-[46px] top-[370px] [--d:.85s]"><Fit width={1184} max={200}>{`${binge?.time}, ${binge?.day}`}</Fit></div>
        </>
      ),
    };
  }

  const spots = columns(perHour, clock.start).flatMap((n, col) =>
    Array.from({ length: n }, (_, k): Spot => ({
      x: 48 + col * PITCH,
      y: 676 - k * PITCH,
      s: 48,
      look: clock.hours.includes((col + clock.start) % 24) ? "paper" : "red",
    })),
  );
  return {
    ground: "red",
    spots: seat(spots),
    body: (
      <>
        <div className="rp-txt rp-paper left-[46px] top-[46px]">
          {clock.headline.map((line) => <Fit key={line} width={640} max={180}>{line}</Fit>)}
        </div>
        <div className="rp-txt rp-ink right-[48px] top-[62px] text-right text-[52px] leading-[1.12] [--d:.9s]">
          {binge && <>Longest binge<br />{binge.time}, {binge.day}</>}
          {since && <div className="text-[36px]">{since}</div>}
        </div>
        <div className="rp-txt rp-ink inset-x-[48px] top-[738px] h-[30px] text-[26px] [--d:.8s]">
          {[0, 6, 12, 18].map((col) => (
            <span key={col} className="absolute" style={{ left: col * PITCH }}>{LABELS[(col + clock.start) % 24]}</span>
          ))}
        </div>
      </>
    ),
  };
};
