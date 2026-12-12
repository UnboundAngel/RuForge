import { useState, type CSSProperties } from "react";
import "./pair-backdrop.css";

/** Cover-like swatches in the Music red family; the wall reads as a library without needing real art before pairing. */
const SWATCHES = [
  "linear-gradient(140deg, #ff1744, #5c0016)",
  "linear-gradient(160deg, #ff7a45, #8c1230)",
  "linear-gradient(130deg, #2a1a1d, #120b0c)",
  "linear-gradient(150deg, #d81b60, #2e0718)",
  "linear-gradient(120deg, #ff4d6d, #ffb199)",
  "linear-gradient(145deg, #3a1520, #1a0b0f)",
  "linear-gradient(135deg, #b3122e, #ff5c5c)",
  "linear-gradient(160deg, #6a0f3a, #ff2a55)",
  "linear-gradient(140deg, #24171a, #3d2127)",
];

const MOTIFS = ["", "disc", "", "bars", "", "", "", "disc"] as const;

const COLUMNS = 4;
const PER_COLUMN = 7;

type Tile = { bg: string; motif: string };

function columnTiles(col: number): Tile[] {
  return Array.from({ length: PER_COLUMN }, (_, i) => ({
    bg: SWATCHES[(col * 5 + i * 2) % SWATCHES.length],
    motif: MOTIFS[(col * 3 + i) % MOTIFS.length],
  }));
}

const WALL = Array.from({ length: COLUMNS }, (_, c) => columnTiles(c));

/** Fixed loop length so a remount (state swap) can resume at the same phase instead of snapping back. */
const LOOP_S = 60;

export function PairBackdrop({ lit }: { lit?: boolean }) {
  const [phase] = useState(() => `-${((Date.now() / 1000) % LOOP_S).toFixed(2)}s`);
  return (
    <div className={`pair-bg${lit ? " pair-bg--lit" : ""}`} style={{ "--pair-phase": phase } as CSSProperties} aria-hidden>
      <div className="pair-bg-mesh" />
      <div className="pair-bg-wall">
        {WALL.map((tiles, c) => (
          <div key={c} className="pair-bg-col">
            {[...tiles, ...tiles].map((t, i) => (
              <span key={i} className={`pair-bg-tile${t.motif ? ` pair-bg-tile--${t.motif}` : ""}`} style={{ background: t.bg }} />
            ))}
          </div>
        ))}
      </div>
      <div className="pair-bg-scrim" />
      <div className="pair-bg-grain" />
    </div>
  );
}
