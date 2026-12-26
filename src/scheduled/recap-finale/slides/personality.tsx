import { mid, seat, wobble, type Spot } from "../stage/geometry";
import type { SlideMaker } from "./slide";

const INKS = [["ink", "paper"], ["red", "paper"], ["ink", "red"], ["red", "ink"]];
const ROW = 244;
const SQUARE = 226;

/** One pasted letter per square, like a ransom note, over a layer of covers. */
export const personality: SlideMaker = ({ data, bare, since }) => {
  const { label, blurb } = data.personality!;
  const the = /^the /i.test(label);
  const rows = label.replace(/^the /i, "").toUpperCase().split(/\s+/);
  const pitch = Math.min(234, 1184 / Math.max(...rows.map((r) => r.length)));
  const box = pitch - 8;

  const letters = rows.flatMap((word, r) =>
    [...word].map((ch, c) => ({
      ch,
      x: 640 + (c - word.length / 2) * pitch + 4,
      y: 92 + r * ROW,
    })),
  );
  const spots: Spot[] = letters.map(({ x, y }, n) =>
    mid(x + box / 2, y + SQUARE / 2, SQUARE + 14, wobble(n, 5) + (n % 2 ? 6 : -6)));
  // Covers take the room a short word leaves at both ends, or a whole missing second row.
  const beside = (from: number, to: number, y: number) => {
    const n = Math.floor((to - from + 20) / 234);
    for (let i = 0; i < n; i++) {
      spots.push({ ...mid(from + ((i + 0.5) * (to - from)) / n, y + SQUARE / 2, 222, wobble(spots.length, 4)), z: 2 });
    }
  };
  rows.forEach((word, r) => {
    const gap = (1184 - word.length * pitch) / 2;
    beside(48, 48 + gap, 92 + r * ROW);
    beside(1232 - gap, 1232, 92 + r * ROW);
  });
  if (rows.length === 1) beside(48, 1232, 92 + ROW);

  return {
    ground: "paper",
    spots: bare ? new Map() : seat(spots),
    body: (
      <>
        {letters.map(({ ch, x, y }, n) => {
          const [bg, fg] = INKS[n % INKS.length];
          return (
            <div
              key={n}
              className={`rp-txt rp-slap rp-${fg} grid place-items-center pb-[14px]`}
              style={{
                left: x,
                top: y,
                width: box,
                height: SQUARE,
                background: `var(--${bg})`,
                fontSize: Math.min(208, box * 1.36),
                rotate: `${wobble(n + 3, 4)}deg`,
                ["--d" as string]: `${0.55 + n * 0.05}s`,
              }}
            >
              {ch}
            </div>
          );
        })}
        {the && <div className="rp-txt rp-slab left-[44px] top-[44px] z-[9] rotate-[-4deg] text-[64px] [--d:1.1s]">The</div>}
        {since && <div className="rp-txt rp-ink right-[48px] top-[44px] text-[36px] [--d:1.2s]">{since}</div>}
        <div className="rp-txt rp-ink left-[60px] top-[626px] w-[1160px] whitespace-normal text-balance text-[62px] leading-[1.14] [--d:1.15s]">
          {blurb}
        </div>
      </>
    ),
  };
};
