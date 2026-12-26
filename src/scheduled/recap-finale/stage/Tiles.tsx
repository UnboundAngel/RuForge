import { memo, useLayoutEffect, useRef } from "react";
import { TILES, type Prints } from "../prints/castCovers";
import { INK, PAPER, RED, type Look } from "../prints/ink";
import type { Ground } from "../slides/slide";
import { away, type Spot, type View } from "./geometry";

const BASE = 300;
const LOOKS: Look[] = ["paper", "red", "solid", "dots", "smooth"];

function Print({ art, on }: { art: HTMLCanvasElement; on: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => ref.current?.replaceChildren(art), [art]);
  return <div ref={ref} className="rp-print" style={{ opacity: on ? 1 : 0 }} />;
}

type Props = { prints: Prints[]; spots: Map<number, Spot>; view: View; ground: Ground };

/** The same 80 covers play every slide. Without covers they are flat squares, and only where they draw something. */
export const Tiles = memo(function Tiles({ prints, spots, view, ground }: Props) {
  return Array.from({ length: TILES }, (_, i) => {
    const { x, y, s, r = 0, o = 1, z = 1, look = "paper", delay = (((i * 37) % TILES) / TILES) * 0.28 } =
      spots.get(i) ?? away(i, view);
    const art = prints[i];
    return (
      <div
        key={i}
        className="rp-tile"
        style={{
          transform: `translate(${x}px, ${y}px) rotate(${r}deg) scale(${s / BASE})`,
          opacity: o,
          zIndex: z,
          ["--td" as string]: `${delay}s`,
        }}
      >
        {art ? (
          // The paper print stays underneath, so a change of ink never shows a hole.
          LOOKS.map((l) => art[l] && <Print key={l} art={art[l]} on={l === "paper" || l === look} />)
        ) : (
          <>
            <div className="rp-print" style={{ background: PAPER }} />
            <div className="rp-print" style={{ background: ground === "red" ? INK : RED, opacity: look === "red" ? 1 : 0 }} />
          </>
        )}
      </div>
    );
  });
});
