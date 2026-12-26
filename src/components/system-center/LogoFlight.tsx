import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { animate, useReducedMotion } from "motion/react";
import { useAppLogo } from "@/lib/appLogo";
import { LOGO_FLIGHT_S, LOGO_LIFT_DELAY_S, logoFlightProgress } from "./logoFlightPath";
import { useSystemCenterStore, type LogoOrigin } from "./systemCenterStore";

/** `origin` set: the open flight starts from that logo instead of the title bar. */
type Flight = { id: number; dir: "in" | "out"; from: DOMRect; origin?: LogoOrigin };

/** The title bar can hold more than one logo (one per mode's chrome); only the one on screen counts. */
function barLogo(): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>("[data-rf-capture-trigger] img")) {
    if (el.getBoundingClientRect().width > 0) return el;
  }
  return null;
}

function heroLogo(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-system-center-logo]");
}

// The landing pad keeps the copy on screen a beat after it lands, so the real logo's fade-in never shows a gap.
const HANDOFF_MS = 180;
// Drawn at the hero's size (`size-32`) and scaled down, so the big end of the flight stays sharp.
const FLYER_PX = 128;

function FlyingLogo({ flight, onLanded }: { flight: Flight; onLanded: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLImageElement>(null);
  const logo = useAppLogo();
  // The title bar draws the thicker small variant, so the flyer fades from it to the master by size instead of snapping at either end.
  const barPicture = useAppLogo(32);
  const { from, dir, origin } = flight;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let bar = dir === "in" ? from : (barLogo()?.getBoundingClientRect() ?? from);
    let hero = dir === "out" ? from : (heroLogo()?.getBoundingClientRect() ?? from);
    // Progress always runs title bar to panel; closing plays the same path backwards.
    const place = (t: number) => {
      // The panel is still scaling under the hero while the logo flies, so both ends are re-read every frame.
      if (!origin) bar = barLogo()?.getBoundingClientRect() ?? bar;
      if (dir === "in") hero = heroLogo()?.getBoundingClientRect() ?? hero;
      const raw = logoFlightProgress(dir === "in" ? t : 1 - t);
      // The title bar trip leads with the drop; a trip from beside the panel is mostly sideways, so the sideways move leads instead.
      const p = origin ? { x: raw.y, y: raw.x, size: raw.size } : raw;
      const size = bar.width + (hero.width - bar.width) * p.size;
      const cx = bar.left + bar.width / 2 + (hero.left + hero.width / 2 - (bar.left + bar.width / 2)) * p.x;
      const cy = bar.top + bar.height / 2 + (hero.top + hero.height / 2 - (bar.top + bar.height / 2)) * p.y;
      const tilt = (origin?.rotate ?? 0) * (1 - p.size);
      // Turns about the logo's middle, so the tilt never pulls it off its path.
      el.style.transform = `translate3d(${cx}px, ${cy}px, 0) scale(${size / FLYER_PX}) rotate(${tilt}deg) translate(${-FLYER_PX / 2}px, ${-FLYER_PX / 2}px)`;
      if (barRef.current) barRef.current.style.opacity = String(1 - p.size);
    };
    place(0);
    const controls = animate(0, 1, {
      duration: LOGO_FLIGHT_S,
      ease: "linear",
      // A logo already on screen leaves at the click; the title bar one waits for the panel to start.
      delay: dir === "in" && !origin ? LOGO_LIFT_DELAY_S : 0,
      onUpdate: place,
      onComplete: () => {
        // Fades over the handoff, so a different picture (dev builds draw the dev icon in the panel) crossfades instead of popping.
        if (origin) el.style.opacity = "0";
        onLanded();
      },
    });
    return () => controls.stop();
  }, [flight, from, dir, origin, onLanded]);

  return createPortal(
    <div
      ref={ref}
      aria-hidden
      className="pointer-events-none fixed left-0 top-0 z-[460] origin-top-left select-none size-32 transition-opacity duration-150 will-change-transform"
    >
      <img src={origin?.src ?? logo} alt="" draggable={false} className="absolute inset-0 size-full object-cover" />
      {origin ? null : <img ref={barRef} src={barPicture} alt="" draggable={false} className="absolute inset-0 size-full object-cover" />}
    </div>,
    document.body,
  );
}

/**
 * Lifts the title bar logo into the System Center's hero when it opens, and flies it home when it
 * closes. Opened from a logo elsewhere (the store's `origin`), that one flies in instead, and the
 * close still flies home to the title bar. Without a hero on screen (another tab) or with reduced motion, both logos simply stay put.
 */
export function LogoFlight() {
  const open = useSystemCenterStore((s) => s.open);
  const setLogo = useSystemCenterStore((s) => s.setLogo);
  const reduce = useReducedMotion();
  const [flight, setFlight] = useState<Flight | null>(null);
  const wasOpen = useRef(open);
  const nextId = useRef(0);

  useEffect(() => {
    if (open === wasOpen.current) return;
    wasOpen.current = open;
    if (reduce) {
      setLogo("bar");
      return;
    }
    if (open) {
      const { origin, tab } = useSystemCenterStore.getState();
      if (tab !== "home") return;
      // Either way the title bar gives up its logo while the panel holds it, so closing flies it home.
      const from = origin?.rect ?? barLogo()?.getBoundingClientRect();
      if (!from) return;
      setLogo("away", true);
      setFlight({ id: ++nextId.current, dir: "in", from, origin: origin ?? undefined });
      return;
    }
    const hero = heroLogo();
    if (!hero || useSystemCenterStore.getState().logo !== "away") {
      setLogo("bar");
      setFlight(null);
      return;
    }
    setLogo("away", true);
    setFlight({ id: ++nextId.current, dir: "out", from: hero.getBoundingClientRect() });
  }, [open, reduce, setLogo]);

  const onLanded = useCallback(() => {
    if (!flight) return;
    const id = flight.id;
    if (flight.dir === "in") setLogo("away", false);
    else setLogo("bar");
    window.setTimeout(() => setFlight((f) => (f?.id === id ? null : f)), HANDOFF_MS);
  }, [flight, setLogo]);

  if (!flight || typeof document === "undefined") return null;
  return <FlyingLogo key={flight.id} flight={flight} onLanded={onLanded} />;
}
