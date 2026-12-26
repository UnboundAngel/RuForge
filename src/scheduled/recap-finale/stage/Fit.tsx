import { HoverMarqueeText } from "@/components/music/HoverMarqueeText";

type Props = {
  children: string;
  width: number;
  /** Height the text may take, over one line or two. */
  max: number;
};

/** Smaller than this stops being poster type: the text is cut instead and scrolls on hover. */
const MIN = 28;

let ruler: CanvasRenderingContext2D | null = null;
function widthAt100(text: string): number {
  ruler ??= document.createElement("canvas").getContext("2d")!;
  ruler.font = "100px Anton";
  return ruler.measureText(text.toUpperCase()).width;
}

/** Type as large as fits, on one line or two. */
export function Fit({ children, width, max }: Props) {
  // A hair less than exact, so rounding never overflows the width.
  const sizeOf = (lines: string[]) => Math.min(max / lines.length, (99.5 * width) / Math.max(...lines.map(widthAt100)));
  const split = splitLines(children, 2);
  const lines = sizeOf(split) > sizeOf([children]) ? split : [children];
  const size = sizeOf(lines);

  if (size < MIN) {
    return (
      <div className="pointer-events-auto leading-[1.3]" style={{ fontSize: MIN, width }}>
        <HoverMarqueeText text={children} slow />
      </div>
    );
  }
  return (
    <div style={{ fontSize: size }}>
      {lines.map((line, i) => <div key={i}>{line}</div>)}
    </div>
  );
}

/** Splits a name over at most `max` lines of similar length. */
export function splitLines(text: string, max: number): string[] {
  const words = text.trim().split(/\s+/);
  let best = [words.join(" ")];
  const longest = (lines: string[]) => Math.max(...lines.map((l) => l.length));
  const visit = (from: number, lines: string[]) => {
    if (from === words.length) {
      if (longest(lines) < longest(best)) best = lines;
      return;
    }
    if (lines.length === max) return;
    for (let to = from + 1; to <= words.length; to++) visit(to, [...lines, words.slice(from, to).join(" ")]);
  };
  visit(0, []);
  return best;
}
