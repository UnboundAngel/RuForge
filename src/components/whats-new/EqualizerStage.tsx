import { bandCenterFrac, eqCurvePath, formatEqGain, gainToFrac } from "../settings/equalizer/eqCurveGeometry";
import { PeekReactions } from "./PeekReactions";
import "./equalizerStage.css";

// The promo's state: Bass Booster at Strong with 4k and 8k dragged up, mid-drag on 4k.
const SHOWN = [9, 9, 4.5, 0, -1, 0, 1.5, 5, 6.5, 3];
const ACTIVE = 7;
const WELL_W = 196;
const WELL_H = 92;

const DOTS = SHOWN.map((g, i) => ({ x: bandCenterFrac(i) * WELL_W, y: gainToFrac(g) * WELL_H, on: i === ACTIVE }));
const ACTIVE_DOT = DOTS[ACTIVE]!;

const STAGE_W = 232;
const STAGE_H = 252;

/** Seeded so the ridges never reshuffle between opens. */
function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

// Waveform ridges whose height follows an EQ curve: a bass hump left of center, a presence lift right.
const RIDGES = (() => {
  const rnd = seeded(7);
  const lines = 11;
  return Array.from({ length: lines }, (_, k) => {
    const base = 186 + k * 7;
    const depth = k / (lines - 1);
    const [p1, p2] = [rnd() * 6.28, rnd() * 6.28];
    const amp = 0.6 + 0.4 * Math.sin(k * 0.45 + 1.2);
    let d = "";
    for (let x = -4; x <= STAGE_W + 4; x += 4) {
      const env = 34 * Math.exp(-(((x - 64) / 34) ** 2)) + 24 * Math.exp(-(((x - 176) / 28) ** 2)) + 4;
      const wave = 0.6 + 0.25 * Math.sin(x * 0.09 + p1) + 0.15 * Math.sin(x * 0.21 + p2);
      d += `${d ? "L" : "M"}${x},${Math.round((base - env * amp * wave * (0.55 + depth * 0.6)) * 10) / 10}`;
    }
    return { d, fade: Math.sin(depth * Math.PI) ** 0.7 };
  });
})();

/** This release's headline in the promo's own art: ridges on near-black and the curve mid-drag. */
export function EqualizerStage() {
  return (
    <section className="rf-wn-eq relative isolate flex h-[252px] w-full shrink-0 flex-col overflow-hidden rounded-[14px] px-[18px] pb-3 pt-4 sm:h-full sm:w-[232px]">
      <svg
        viewBox={`0 0 ${STAGE_W} ${STAGE_H}`}
        preserveAspectRatio="xMidYMax slice"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden
      >
        {RIDGES.map(({ d, fade }) => (
          <g key={d}>
            <path d={`${d}L${STAGE_W + 4},${STAGE_H + 4}L-4,${STAGE_H + 4}Z`} className="rf-wn-eq-ridge-fill" />
            <path d={d} fill="none" strokeWidth={1} stroke={`rgb(255 0 51 / ${(0.6 * fade).toFixed(3)})`} />
          </g>
        ))}
      </svg>
      <p className="relative text-[10px] font-bold uppercase tracking-[0.18em] text-white/55">Out now</p>
      <h3 className="font-display relative text-[1.7rem] font-extrabold leading-none tracking-[-0.03em] text-white">Equalizer</h3>
      <div className="rf-wn-eq-well relative mt-3 shrink-0 rounded-[12px]" style={{ height: WELL_H }} aria-hidden>
        <svg viewBox={`0 0 ${WELL_W} ${WELL_H}`} className="absolute inset-0 h-full w-full overflow-visible">
          <line x1={0} x2={WELL_W} y1={WELL_H / 2} y2={WELL_H / 2} stroke="rgb(255 255 255 / 0.1)" />
          <path d={eqCurvePath(SHOWN, WELL_W, WELL_H, true)} fill="rgb(255 0 51 / 0.16)" />
          <path d={eqCurvePath(SHOWN, WELL_W, WELL_H)} fill="none" stroke="#ff0033" strokeWidth={2} strokeLinecap="round" />
          {DOTS.map(({ x, y, on }) => (
            <circle key={x} cx={x} cy={y} r={on ? 4.6 : 3.2} fill="#ff0033" stroke="#181818" strokeWidth={1.6} />
          ))}
        </svg>
        <span
          className="absolute -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-[6px] bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#0f0f0f]"
          style={{ left: ACTIVE_DOT.x, top: ACTIVE_DOT.y - 9 }}
        >
          4 kHz {formatEqGain(SHOWN[ACTIVE]!)}
        </span>
        <svg viewBox="0 0 24 24" className="rf-wn-eq-cursor absolute h-4 w-4" style={{ left: ACTIVE_DOT.x + 3, top: ACTIVE_DOT.y + 3 }}>
          <path d="M4 2.5 19.5 10l-6.6 2 -2.4 6.9Z" fill="#fff" stroke="#0f0f0f" strokeWidth={1.4} strokeLinejoin="round" />
        </svg>
      </div>
      <div className="relative mt-auto flex">
        <PeekReactions peek="equalizer" inline />
      </div>
    </section>
  );
}
