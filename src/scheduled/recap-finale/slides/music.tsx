import { mid, seat, wobble, type Spot } from "../stage/geometry";
import { Fit, splitLines } from "../stage/Fit";
import { count, hoursOf, plural, trackTitle, type SlideMaker } from "./slide";

/** Covers per ring and its radius, inside out. */
const RINGS = [[17, 262], [23, 361], [30, 460]];

/** A record made of covers. */
export const listening: SlideMaker = ({ data, since }) => {
  const hours = hoursOf(data.listenSec);
  const days = Math.floor(data.listenSec / 86400);
  return {
    ground: "ink",
    shade: true,
    spots: seat(
      RINGS.flatMap(([n, radius], ring) =>
        Array.from({ length: n }, (_, i): Spot => {
          const deg = (i / n) * 360 + ring * 5;
          const a = (deg * Math.PI) / 180;
          const at = mid(750 + radius * Math.sin(a), 412 - radius * Math.cos(a), 93, deg);
          return ring === 1 ? { ...at, look: "red" } : at;
        }),
      ),
    ),
    body: (
      <>
        <div className="rp-txt rp-slap rp-paper left-[545px] top-[207px] grid size-[410px] place-content-center justify-items-center gap-[6px] rounded-full bg-[var(--red)] text-center [--d:.6s]">
          <Fit width={320} max={208}>{count(hours)}</Fit>
          <span className="text-[50px]">{hours === 1 ? "hour" : "hours"} of music</span>
        </div>
        <div className="rp-txt rp-paper bottom-[44px] left-[48px] text-[64px] leading-[1.12] [--d:.95s]">
          {days >= 2 && <>{days} days<br />nonstop</>}
          {since && <div className="text-[40px]">{since}</div>}
        </div>
      </>
    ),
  };
};

export const topArtist: SlideMaker = ({ data, cast, since }) => {
  const artist = data.topArtist!;
  const poster = cast.artist;
  const spots = new Map<number, Spot>();
  if (poster !== null) {
    spots.set(poster, { x: 48, y: 88, s: 656, r: -2, z: 5, look: "dots" });
    cast.more.forEach((tile, n) =>
      spots.set(tile, { x: 768 + n * 118, y: 616 + wobble(n + 1, 4), s: 112, r: wobble(n + 1, 2) }));
  }
  const lines = splitLines(artist.label, poster === null ? 2 : 3);
  const [width, tall] = poster === null ? [1184, 520] : [462, 420];
  return {
    ground: "paper",
    spots,
    body: (
      <div className={`rp-txt rp-red top-[64px] ${poster === null ? "left-[46px]" : "left-[766px]"}`}>
        {lines.map((line, i) => (
          <Fit key={i} width={width} max={Math.min(tall / lines.length, 300)}>{line}</Fit>
        ))}
        <div className="rp-txt rp-slab static mt-[22px] w-max text-[76px] [--d:.85s]">{plural(artist.count.value, "play")}</div>
        {since && <div className="rp-txt rp-ink static mt-[14px] text-[36px] [--d:1s]">{since}</div>}
      </div>
    ),
  };
};

const ROW_H = [236, 150, 118, 100, 84];
const PLAYS = [70, 63, 50, 42, 40];
const GAP = 8;

/** A concert bill, the biggest name first. */
export const topSongs: SlideMaker = ({ data, cast, since }) => {
  const songs = data.topTracks;
  const space = since ? 672 : 716;
  const full = ROW_H.slice(0, songs.length).reduce((a, b) => a + b, 0);
  const grow = Math.min(1.45, (space - GAP * (songs.length - 1)) / full);
  let y = 42 + (space - full * grow - GAP * (songs.length - 1)) / 2;
  const rows = songs.map((song, n) => {
    const row = { song, tile: cast.songs[n] ?? null, y, h: ROW_H[n] * grow };
    y += row.h + GAP;
    return row;
  });
  const covered = rows.some((row) => row.tile !== null);
  return {
    ground: "red",
    spots: new Map(rows.flatMap(({ tile, y, h }, n): [number, Spot][] =>
      tile === null ? [] : [[tile, { x: 48, y, s: h, r: wobble(n, 1.2), delay: n * 0.05 }]])),
    body: (
      <>
        {covered && rows.map(({ song, tile, y, h }, n) => tile === null && (
          <div
            key={song.key}
            className="rp-txt rp-paper left-[48px] grid origin-top-left place-items-center bg-[var(--ink)]"
            style={{ top: y, width: h, height: h, rotate: `${wobble(n, 1.2)}deg`, fontSize: h * 0.6, ["--d" as string]: `${0.6 + n * 0.09}s` }}
          >
            {n + 1}
          </div>
        ))}
        {rows.map(({ song, y, h }, n) => {
          const indent = covered ? h + 24 : 0;
          const plays = song.count.value;
          return (
            <div
              key={song.key}
              className="rp-txt inset-x-[48px] flex items-center justify-between"
              style={{ top: y, height: h, paddingLeft: indent, ["--d" as string]: `${0.7 + n * 0.09}s` }}
            >
              <div className={n ? "rp-ink" : "rp-paper"}>
                <Fit width={1184 - indent - (n ? 150 : 280)} max={h * 0.94}>{trackTitle(song.label)}</Fit>
              </div>
              <span className="rp-paper" style={{ fontSize: PLAYS[n] }}>{n ? count(plays) : plural(plays, "play")}</span>
            </div>
          );
        })}
        {since && <div className="rp-txt rp-ink bottom-[32px] left-[48px] text-[30px] [--d:1.2s]">{since}</div>}
      </>
    ),
  };
};
