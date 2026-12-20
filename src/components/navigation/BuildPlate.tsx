import type { CSSProperties } from "react";
import { BUILD_EDITION } from "@/lib/buildChannel";
import { cn } from "@/lib/utils";
import "@/styles/build-edition.css";

type BuildPlateProps = {
  /** CSS color for the edition word; Music passes its own red. */
  ink?: string;
  className?: string;
};

const BLADES = 8;
const HOLE = 13;
const RIM = 100;
const OPEN_BY = 5;

type Blade = { d: string; style: CSSProperties };

/** Shutter blades as in the logo: each blade lies between two neighbouring tangents of the hole. */
function shutterBlades(): Blade[] {
  const lines = Array.from({ length: BLADES }, (_, i) => {
    const a = (i * 2 * Math.PI) / BLADES;
    return { x: Math.cos(a) * HOLE, y: Math.sin(a) * HOLE, dx: -Math.sin(a), dy: Math.cos(a) };
  });
  const toRim = (l: (typeof lines)[number]) => {
    const b = l.x * l.dx + l.y * l.dy;
    const s = -b + Math.sqrt(b * b - (l.x * l.x + l.y * l.y - RIM * RIM));
    return [l.x + s * l.dx, l.y + s * l.dy];
  };
  const pt = (p: number[]) => p.map((v) => v.toFixed(2)).join(" ");
  return lines.map((l, i) => {
    const m = lines[(i + 1) % BLADES];
    const s = ((m.x - l.x) * m.dy - (m.y - l.y) * m.dx) / (l.dx * m.dy - l.dy * m.dx);
    const tip = [l.x + s * l.dx, l.y + s * l.dy];
    const mid = ((i + 1.5) * 2 * Math.PI) / BLADES;
    return {
      d: `M${pt(tip)} L${pt(toRim(m))} A${RIM} ${RIM} 0 0 0 ${pt(toRim(l))} Z`,
      style: {
        "--rf-blade-x": `${(Math.cos(mid) * OPEN_BY).toFixed(2)}px`,
        "--rf-blade-y": `${(Math.sin(mid) * OPEN_BY).toFixed(2)}px`,
      } as CSSProperties,
    };
  });
}

const SHUTTER = BUILD_EDITION ? shutterBlades() : [];

type BuildIrisProps = Pick<BuildPlateProps, "ink"> & {
  /** Center of the logo inside the host, as CSS lengths. */
  hubX: string;
  hubY: string;
  /** Width of the bezel column under the title band; 0 where there is none. */
  rail?: string;
};

/** The faded, turning blades; the parent sets `--rf-iris-x` / `--rf-iris-y`. */
export function IrisShutter() {
  return (
    <span className="rf-build-iris-fade">
      <span className="rf-build-iris">
        <svg viewBox="-100 -100 200 200" width="0" height="0">
          {SHUTTER.map((b) => (
            <path key={b.d} d={b.d} style={b.style} />
          ))}
        </svg>
      </span>
    </span>
  );
}

/** Oversized shutter turning in the window frame behind the logo. The host needs position. */
export function BuildIris({ ink = "var(--accent)", hubX, hubY, rail = "0px" }: BuildIrisProps) {
  if (!BUILD_EDITION) return null;
  return (
    <span
      aria-hidden
      data-rf-iris-main
      className="rf-build-iris-clip pointer-events-none absolute left-0 top-0 -z-10"
      style={
        {
          "--rf-edition-ink": ink,
          "--rf-iris-x": hubX,
          "--rf-iris-y": hubY,
          "--rf-iris-rail": rail,
        } as CSSProperties
      }
    >
      <IrisShutter />
    </span>
  );
}

/** "RuForge Dev" lockup beside the app logo. Renders nothing in release builds. */
export function BuildPlate({ ink = "var(--accent)", className }: BuildPlateProps) {
  if (!BUILD_EDITION) return null;
  return (
    <span
      className={cn(
        "pointer-events-none flex items-baseline gap-1 whitespace-nowrap select-none",
        className,
      )}
      style={{ "--rf-edition-ink": ink } as CSSProperties}
    >
      <span className="font-display text-[16px] font-bold tracking-tight text-stone-100">RuForge</span>
      <span className="rf-build-edition font-display text-[16px] font-black italic tracking-tight">
        {BUILD_EDITION}
      </span>
    </span>
  );
}
