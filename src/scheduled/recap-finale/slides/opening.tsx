import { NO_CAST } from "../prints/castCovers";
import { mid, seat, wobble, type Spot } from "../stage/geometry";
import { Fit, splitLines } from "../stage/Fit";
import { plural, trackTitle, type SlideMaker } from "./slide";

/** 4 x 7 digits, one string per number, read row by row. */
const DIGITS = [
  "1111100110011001100110011111",
  "0110111001100110011001101111",
  "1111000100011111100010001111",
  "1111000100011111000100011111",
  "1001100110011111000100010001",
  "1111100010001111000100011111",
  "1111100010001111100110011111",
  "1111000100010001000100010001",
  "1111100110011111100110011111",
  "1111100110011111000100011111",
];

export const opener: SlideMaker = ({ data, cast }) => {
  const spots: Spot[] = [...String(data.year)].flatMap((digit, g) =>
    [...DIGITS[Number(digit)]].flatMap((bit, i) =>
      bit === "1"
        ? [{ x: 51 + (g * 5 + (i % 4)) * 62, y: 62 + Math.floor(i / 4) * 62, s: 60, r: wobble(g * 28 + i, 2.5) }]
        : [],
    ),
  );
  // Spare covers wait behind the digits.
  while (spots.length < cast.prints.length) spots.push({ x: 640, y: 280, s: 58, o: 0 });
  const downloads = data.downloads > 0 ? `${plural(data.downloads, "download")}.` : "";
  const few = cast.fromYear && data.downloads > cast.prints.length ? " These are a few of them." : "";
  const line = cast === NO_CAST ? "Printing your posters" : downloads + few;
  return {
    ground: "red",
    spots: seat(spots),
    body: (
      <>
        <div className="rp-txt rp-ink left-[49px] top-[532px]">
          <Fit width={1178} max={190}>Your year in RuForge</Fit>
        </div>
        <div className="rp-txt rp-paper left-[52px] top-[726px] text-[36px] [--d:.85s]">{line}</div>
      </>
    ),
  };
};

/** A cover with fewer pixels than this is framed; filling the window would only enlarge its flaws. */
const FULL_BLEED_PX = 1000;

export const firstSong: SlideMaker = ({ data, cast, view, since }) => {
  const song = data.firstSong!;
  const title = trackTitle(song.label);
  const date = new Date(song.ts).toLocaleDateString("en-US", { month: "long", day: "numeric" });
  const caption = since ? `Your first song ${since}, on ${date}` : `Your first song, ${date}`;
  const pixels = cast.first === null ? 0 : (cast.prints[cast.first].smooth?.width ?? 0);

  if (cast.first !== null && pixels < FULL_BLEED_PX) {
    const size = Math.min(676, Math.max(340, pixels));
    return {
      ground: "paper",
      spots: new Map([[cast.first, { ...mid(1232 - 338, 398, size, 2), z: 5, look: "smooth" }]]),
      body: (
        <>
          <div className="rp-txt rp-ink left-[46px] top-[62px]">
            <Fit width={470} max={330}>{`Your first song${since ? ` ${since}` : ""}`}</Fit>
            <div className="rp-red mt-[14px] text-[56px]">{date}</div>
          </div>
          <div className="rp-txt rp-slap rp-slab bottom-[44px] left-[48px] px-[24px] pb-[16px] [--d:.85s]">
            <Fit width={1100} max={250}>{title}</Fit>
          </div>
        </>
      ),
    };
  }

  const w = view.right - view.left;
  const h = view.bottom - view.top;
  const size = Math.max(w, h) + 12;
  // Biased upwards: faces and titles sit in the upper half of most covers.
  const cover: Spot = { ...mid(640, 0, size), y: view.top - 6 - (size - h) * 0.3, z: 5, look: "smooth" };
  return {
    ground: "paper",
    shade: cast.first !== null,
    spots: cast.first === null ? new Map() : new Map([[cast.first, cover]]),
    body: (
      <>
        {cast.first === null ? (
          <div className="rp-txt rp-red left-[46px] top-[70px] [--d:.6s]">
            {splitLines(title, 3).map((line, i, all) => (
              <Fit key={i} width={1188} max={560 / all.length}>{line}</Fit>
            ))}
          </div>
        ) : (
          <div className="rp-txt rp-sheet left-[48px] top-[64px] px-[22px] pb-[14px] pt-[4px] [--d:.95s]">
            <Fit width={1130} max={220}>{title}</Fit>
          </div>
        )}
        <div className="rp-txt rp-slab bottom-[44px] left-[48px] text-[40px] [--d:1.1s]">{caption}</div>
      </>
    ),
  };
};
