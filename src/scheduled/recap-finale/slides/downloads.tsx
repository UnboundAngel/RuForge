import { TILES } from "../prints/castCovers";
import { mid, seat, seatOf, wobble, type Spot } from "../stage/geometry";
import { Fit } from "../stage/Fit";
import { count, dateParts, monthName, plural, sizeLabel, type SlideMaker } from "./slide";

/** Everything dropped in a pile on the floor. */
export const downloads: SlideMaker = ({ data, bare, since, view }) => {
  const reach = (view.right - view.left) / 2;
  const size = data.downloadBytes > 0 ? sizeLabel(data.downloadBytes) : null;
  const pile = Array.from({ length: TILES }, (_, n): Spot => {
    const u = ((n * 0.618) % 1) * 2 - 1;
    const y = view.bottom - 300 + u * u * 120 + (n / TILES) * 270;
    return { ...mid(640 + u * reach, y, 178, wobble(n, 24)), z: 1 + n };
  });
  return {
    ground: "red",
    spots: bare ? new Map() : seat(pile),
    body: (
      <>
        <div className="rp-txt rp-paper left-[42px] top-[34px] z-0 [--d:.5s]">
          <Fit width={bare ? 1180 : 640} max={bare ? 480 : 430}>{count(data.downloads)}</Fit>
        </div>
        <div
          className={`rp-txt rp-ink [--d:.8s] ${bare ? "top-[520px]" : "top-[76px]"}`}
          style={{ left: bare ? 48 : Math.min(716, 86 + String(data.downloads).length * 210) }}
        >
          <Fit width={516} max={200}>{data.downloads === 1 ? "download" : "downloads"}</Fit>
          {(size || since) && (
            <div className="rp-paper mt-[14px]">
              {size && <Fit width={516} max={110}>{size}</Fit>}
              {since && <div className="text-[52px]">{since}</div>}
            </div>
          )}
        </div>
      </>
    ),
  };
};

/** A sheet torn off a calendar, with that day's downloads lined up underneath. */
export const biggestDay: SlideMaker = ({ data, cast, bare, since }) => {
  const big = data.biggestDay!;
  const { month, day } = dateParts(big.date);
  const spots = new Map<number, Spot>();
  if (cast.day !== null) {
    spots.set(cast.day, { x: 618, y: 44, s: 626, r: 2, z: 5, look: "dots" });
    const line = [...cast.dayFiles];
    for (let n = 0; line.length < TILES - 1 && n < TILES; n++) {
      const tile = seatOf(n);
      if (tile !== cast.day && !line.includes(tile)) line.push(tile);
    }
    // A single download is already the poster.
    line.slice(0, big.downloads > 1 ? Math.min(21, big.downloads) : 0).forEach((tile, n) =>
      spots.set(tile, { x: 48 + n * 56.6, y: 706 + wobble(n + 1, 3), s: 54, r: wobble(n + 1, 2) }));
  }
  return {
    ground: "paper",
    spots,
    body: (
      <>
        <div className="rp-txt rp-ink left-[48px] top-[52px]">
          <Fit width={bare ? 1184 : 500} max={150}>{monthName(month)}</Fit>
        </div>
        <div className="rp-txt rp-red left-[40px] top-[172px] text-[470px]">{day}</div>
        <div className={`rp-txt rp-slab z-[9] text-[58px] [--d:.95s] ${bare ? "left-[48px] top-[676px]" : "left-[590px] top-[576px]"}`}>
          {plural(big.downloads, "download")} in one day
          {since && <div className="text-[34px]">the most {since}</div>}
        </div>
      </>
    ),
  };
};
