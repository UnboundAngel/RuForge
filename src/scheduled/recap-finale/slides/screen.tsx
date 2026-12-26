import { formatDurationShort } from "../formatRecap";
import { seat, turn, type Spot } from "../stage/geometry";
import { Fit, splitLines } from "../stage/Fit";
import { count, hoursOf, type SlideMaker } from "./slide";

const MIN_SPONSOR_SEC = 120;

/** Two film reels of the user's videos. */
export const watching: SlideMaker = ({ data, cast, since }) => {
  const hours = hoursOf(data.watchSec);
  const channel = data.topChannel?.label;
  const reels = cast.videos.length > 0;
  const frames = reels ? Array.from({ length: 10 }, (_, n) => cast.videos[n % cast.videos.length]) : [];
  // One tile cannot be in two places, so a short list leaves the reels short.
  const tiles = [...new Set(frames)];
  const left = reels ? 570 : 1184;
  const numbers = hours >= 1;
  return {
    ground: "ink",
    shade: true,
    spots: seat(
      tiles.map((_, n): Spot => {
        const reel = n % 2;
        const row = tiles.length > 6 ? Math.floor(n / 2) : Math.floor(n / 2) + 1;
        const at = turn({ x: reel ? 976 : 660, y: row * 306 - (reel ? 210 : 366), s: 300 }, 7, 960, 400);
        return { ...at, look: reel ? "red" : "paper", delay: row * 0.03 };
      }),
      tiles,
    ),
    body: (
      <>
        <div className="rp-txt rp-paper left-[40px] top-[62px]">
          {numbers ? (
            <Fit width={left} max={430}>{count(hours)}</Fit>
          ) : (
            splitLines(channel ?? "", 3).map((line, i) => <Fit key={i} width={left} max={150}>{line}</Fit>)
          )}
        </div>
        <div className="rp-txt rp-paper left-[48px] top-[516px] text-[76px] [--d:.8s]">
          {numbers ? `${hours === 1 ? "hour" : "hours"} watched` : "your top channel"}
          {since && <div className="rp-red mt-[8px] text-[40px]">{since}</div>}
        </div>
        {data.sponsorSec >= MIN_SPONSOR_SEC && (
          <div className="rp-txt rp-paper bottom-[48px] left-[48px] text-[36px] [--d:1.05s]">
            {formatDurationShort(data.sponsorSec)} of sponsors skipped
          </div>
        )}
        {numbers && channel && (
          <div className={`rp-txt rp-slab [--d:.95s] ${reels ? "left-[716px] top-[560px] rotate-[7deg]" : "bottom-[44px] right-[48px]"}`}>
            <Fit width={490} max={64}>{`#1 ${channel}`}</Fit>
          </div>
        )}
      </>
    ),
  };
};

const PAD = [
  "0011100011100",
  "0111111111110",
  "1110111110111",
  "1100011101011",
  "1110111110111",
  "1111111111111",
  "1110000000111",
  "0110000000110",
];
const BUTTONS = [[3, 2], [2, 3], [3, 3], [4, 3], [3, 4], [9, 2], [8, 3], [10, 3], [9, 4]];
const PAD_CELLS = PAD.flatMap((row, y) => [...row].flatMap((bit, x) => (bit === "1" ? [[x, y]] : [])));

function PadBacking() {
  const block = ([x, y]: number[], grow: number, color: string) => (
    <b
      key={`${x}-${y}-${color}`}
      className={`absolute ${color}`}
      style={{ left: x * 66 - 1 - grow, top: y * 66 - 1 - grow, width: 66 + grow * 2, height: 66 + grow * 2 }}
    />
  );
  return (
    <div className="rp-txt left-[368px] top-[62px] z-0 h-[528px] w-[858px] origin-[432px_258px] rotate-[4deg] [--d:.6s]">
      {PAD_CELLS.map((c) => block(c, 9, "bg-[var(--ink)]"))}
      {BUTTONS.map((c) => block(c, 0, "bg-[var(--red)]"))}
    </div>
  );
}

/** A gamepad made of covers. */
export const games: SlideMaker = ({ data, since }) => {
  const game = data.topGame;
  const hours = hoursOf(game?.seconds?.value || data.gameSec);
  const named = game !== null && Boolean(game.seconds?.value);
  return {
    ground: "paper",
    spots: seat(PAD_CELLS.map(([x, y]) => turn({ x: 368 + x * 66, y: 62 + y * 66, s: 64 }, 4, 800, 320))),
    body: (
      <>
        <PadBacking />
        <div className="rp-txt rp-red bottom-[36px] left-[46px]">
          <Fit width={760} max={230}>{game?.label ?? "Game time"}</Fit>
        </div>
        <div className="rp-txt rp-ink left-[48px] top-[66px] [--d:.85s]">
          <Fit width={300} max={150}>{count(hours)}</Fit>
          <div className="mt-[16px] text-[52px] leading-[1.12]">
            {hours === 1 ? "hour" : "hours"}
            {!named && " played"}
            {since && <><br />{since.split(" ")[0]}<br />{since.split(" ")[1]}</>}
          </div>
        </div>
        {data.longestGameSec > 0 && (
          <div className="rp-txt rp-ink bottom-[58px] right-[48px] text-right text-[52px] leading-[1.12] [--d:1s]">
            One game, one day
            <br />
            {formatDurationShort(data.longestGameSec)}
          </div>
        )}
      </>
    ),
  };
};
