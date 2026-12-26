import { useEffect, useRef } from "react";
import { TILES, type Prints } from "../prints/castCovers";
import { PAPER, RED } from "../prints/ink";
import { H, mid, seat, seatOf, W, type Spot } from "../stage/geometry";
import { Fit } from "../stage/Fit";
import type { RecapBundle } from "../types";
import { dateParts, monthName, monthShort, plural, type SlideMaker } from "./slide";

const QUIET = "#2e2620";
/** From this month on the few months with data get the big grid, and the rest shrink to a strip. */
const LATE_START = 9;

type Day = { month: number; day: number; date: string; active: boolean; streak: boolean };
type Cell = { x: number; y: number; s: number };

function yearDays(data: RecapBundle): Day[] {
  const active = new Set(
    data.calendar
      .filter((d) => d.downloads.value + d.watchSec.value + d.listenSec.value + d.activeMinutes.value > 0)
      .map((d) => d.date),
  );
  const days: Day[] = [];
  for (const at = new Date(data.year, 0, 1); at.getFullYear() === data.year; at.setDate(at.getDate() + 1)) {
    const month = at.getMonth();
    const day = at.getDate();
    const date = `${data.year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    days.push({ month, day, date, active: active.has(date), streak: false });
  }
  let run = 0;
  for (let i = 0; i < days.length; i++) {
    run = days[i].active ? run + 1 : 0;
    if (run > 0 && run === data.bestStreak) {
      for (let k = i - run + 1; k <= i; k++) days[k].streak = true;
      break;
    }
  }
  return days;
}

function layout(year: number, first: number) {
  const late = first >= LATE_START;
  const pitch = Math.min(132.4, 1198 / first);
  const dot = Math.min(16, pitch / 8.2);
  const cell = ({ month, day }: { month: number; day: number }): Cell => {
    const slot = new Date(year, month, 1).getDay() + day - 1;
    const col = slot % 7;
    const row = Math.floor(slot / 7);
    if (!late) return { x: 49 + (month % 6) * 200.4 + col * 26, y: 270 + Math.floor(month / 6) * 262 + row * 26, s: 24 };
    if (month < first) return { x: 51 + month * pitch + col * dot, y: 232 + row * dot, s: dot - 3 };
    return { x: 51 + (month - first) * 402 + col * 54, y: 414 + row * 54, s: 49 };
  };
  const label = (month: number) => {
    if (!late) return { left: 49 + (month % 6) * 200.4, top: 224 + Math.floor(month / 6) * 262, fontSize: 34 };
    if (month < first) return { left: 51 + month * pitch, top: 202, fontSize: 19 };
    return { left: 51 + (month - first) * 402, top: 356, fontSize: 38 };
  };
  return { late, cell, label };
}

/** Quiet days, plus every active day there is no flying cover left for. */
function Sheet({ quiet, still, prints }: { quiet: Cell[]; still: (Cell & { streak: boolean })[]; prints: Prints[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = QUIET;
    for (const c of quiet) ctx.fillRect(c.x, c.y, c.s, c.s);
    still.forEach((c, n) => {
      const art = prints.length ? prints[seatOf(n)][c.streak ? "red" : "paper"] : null;
      ctx.fillStyle = c.streak ? RED : PAPER;
      if (art) ctx.drawImage(art, c.x, c.y, c.s, c.s);
      else ctx.fillRect(c.x, c.y, c.s, c.s);
    });
  }, [quiet, still, prints]);
  return <canvas ref={ref} width={W * 2} height={H * 2} className="rp-txt rp-still inset-0 z-0 size-full [--d:.55s]" />;
}

export const calendar: SlideMaker = ({ data, cast }) => {
  const first = data.since.calendar ?? 0;
  const { late, cell, label } = layout(data.year, first);
  const days = yearDays(data);
  const active = days.filter((d) => d.active);
  const big = cast.day !== null ? data.biggestDay : null;

  const spots = new Map<number, Spot>();
  if (big) {
    const c = cell(dateParts(big.date));
    const s = late ? 141 : 62;
    spots.set(cast.day!, { ...mid(c.x + c.s / 2, c.y + c.s / 2, s, -5), z: 5 });
  }
  const small = active.filter((d) => d.date !== big?.date);
  const flying = new Set(small.length <= TILES - 1
    ? small
    : Array.from({ length: TILES - 1 }, (_, n) => small[Math.floor((n * small.length) / (TILES - 1))]));
  const free = Array.from({ length: TILES }, (_, n) => seatOf(n)).filter((i) => i !== cast.day);
  const seats = [...flying].map((d): Spot => ({ ...cell(d), look: d.streak ? "red" : "paper" }));
  for (const [tile, spot] of seat(seats, free)) spots.set(tile, spot);

  const streak = active.filter((d) => d.streak);
  const name = (d: Day) => `${monthShort(d.month)} ${d.day}`;
  return {
    ground: "ink",
    spots,
    body: (
      <>
        <Sheet
          quiet={days.filter((d) => !d.active).map(cell)}
          still={small.filter((d) => !flying.has(d)).map((d) => ({ ...cell(d), streak: d.streak }))}
          prints={cast.prints}
        />
        <div className="rp-txt rp-still inset-0 [--d:.55s]">
          {Array.from({ length: 12 }, (_, m) => (
            <span key={m} className="absolute" style={{ ...label(m), color: m < first ? "#a89c88" : PAPER }}>
              {monthShort(m)}
            </span>
          ))}
        </div>
        <div className="rp-txt rp-paper left-[49px] top-[50px]">
          <Fit width={790} max={124}>
            {`${plural(data.activeDays, "day")} ${first > 0 ? `since ${monthName(first)}` : "in here"}`}
          </Fit>
        </div>
        {data.bestStreak > 1 && (
          <div className="rp-txt rp-red right-[53px] top-[76px] text-right text-[36px] leading-[1.25] [--d:.95s]">
            Best streak: {plural(data.bestStreak, "day")}
            {streak.length > 0 && <><br />{name(streak[0])} to {name(streak[streak.length - 1])}</>}
          </div>
        )}
      </>
    ),
  };
};
