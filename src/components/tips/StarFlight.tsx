import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { cubicBezier, motion, useReducedMotion } from "motion/react";
import { OVERLAY_EASE } from "@/lib/overlayMotion";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useStarFlight, type Flight, type Point } from "./starFlightStore";
import { showGithubStarTip } from "./useGithubStarAsk";
import "./starFlight.css";

const STAR = "M24 5.5 L29.4 17.6 L42.4 18.9 L32.6 27.6 L35.4 40.5 L24 33.8 L12.6 40.5 L15.4 27.6 L5.6 18.9 L18.6 17.6 Z";
/** Drawn big on the welcome itself, then shrunk into the card's icon. */
const SIZE = 176;
const ICON = 64;
const DRAW_S = 0.9;
const FILL_S = 0.3;
const FLY_AT = DRAW_S + FILL_S + 0.2;
const FLY_S = 1.2;
/** The card starts fading in partway through the throw, so it is there to catch the star. */
const CARD_AT = 0.25;
/** Where the card's icon will sit before the card has mounted: TipBox is 288 wide, 16px from the right, 16px padding. */
const DOCK_FROM_RIGHT = 16 + 288 - 16 - ICON / 2;
const DOCK_FROM_BOTTOM = 48 + 120;
const DOCK_FROM_BOTTOM_PLAYER = 112 + 120;
const ENDING_LINE = "You're set. RuForge is just me building it, so a star on GitHub really helps more people find it.";

const easeX = cubicBezier(0.45, 0, 0.25, 1);
/** y dips up first (negative control point), so with x on its own curve the path reads as a throw. */
const easeY = cubicBezier(0.55, -0.7, 0.55, 1);
/** Ease-in: it stays big through the arc and only shrinks into the icon on the way down. */
const easeScale = cubicBezier(0.7, 0, 0.9, 0.5);

function StarMark({ size }: { size: number }) {
  return (
    <svg className="rf-star-mark" width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <path d={STAR} />
    </svg>
  );
}

/** The card's icon stays empty while the star is still in the air, so the landing is the swap. */
function DockedStar() {
  const flying = useStarFlight((s) => s.flight !== null);
  return (
    <span className="rf-star-dock" data-flying={flying || undefined}>
      <StarMark size={ICON} />
    </span>
  );
}

function showCard(demo: boolean) {
  const onClose = demo ? undefined : () => void useRuforgeStore.getState().updateSetting("githubStarAsked", true);
  showGithubStarTip(onClose, { message: ENDING_LINE, icon: <DockedStar /> });
}

/** The live icon once the card is up (it rises in and can move when the player opens), else its expected spot. */
function dockPoint(clearPlayerDock: boolean): Point {
  const r = document.querySelector(".rf-star-dock")?.getBoundingClientRect();
  if (r && r.width > 0) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  return {
    x: window.innerWidth - DOCK_FROM_RIGHT,
    y: window.innerHeight - (clearPlayerDock ? DOCK_FROM_BOTTOM_PLAYER : DOCK_FROM_BOTTOM),
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Driven per frame rather than as a fixed tween: the route the welcome hands over to can open the player mid-flight,
 * which moves the card up, so the dock point is read live every frame.
 */
function useThrow(flight: Flight | null, clearPlayerDock: boolean, el: React.RefObject<HTMLDivElement | null>) {
  const dock = useRef(clearPlayerDock);
  dock.current = clearPlayerDock;

  useEffect(() => {
    if (!flight) return;
    const from = flight.from ?? { x: window.innerWidth / 2, y: window.innerHeight * 0.42 };
    const t0 = performance.now();
    let carded = false;
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(Math.max(((now - t0) / 1000 - FLY_AT) / FLY_S, 0), 1);
      const to = dockPoint(dock.current);
      const x = lerp(from.x, to.x, easeX(p)) - SIZE / 2;
      const y = lerp(from.y, to.y, easeY(p)) - SIZE / 2;
      const s = lerp(1, ICON / SIZE, easeScale(p));
      if (el.current) el.current.style.transform = `translate(${x}px, ${y}px) scale(${s}) rotate(${easeX(p) * 144}deg)`;
      if (!carded && p >= CARD_AT) {
        carded = true;
        showCard(flight.demo);
      }
      if (p >= 1) {
        useStarFlight.setState({ flight: null });
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [flight, el]);
}

/** Mounted outside the toast host, so a welcome closing over Home still gets its throw. */
export function StarFlight({ clearPlayerDock }: { clearPlayerDock: boolean }) {
  const flight = useStarFlight((s) => s.flight);
  const reduce = useReducedMotion();
  const el = useRef<HTMLDivElement>(null);
  useThrow(reduce ? null : flight, clearPlayerDock, el);

  useEffect(() => {
    if (!flight || !reduce) return;
    useStarFlight.setState({ flight: null });
    showCard(flight.demo);
  }, [flight, reduce]);

  if (!flight || reduce) return null;
  // Portaled like the welcome itself: inside the app root it would sit under the welcome's layer.
  return createPortal(
    <div ref={el} key={flight.id} className="rf-star-flight" style={{ width: SIZE, height: SIZE }}>
      <svg width={SIZE} height={SIZE} viewBox="0 0 48 48" className="rf-star-mark" aria-hidden>
        <motion.path
          d={STAR}
          initial={{ pathLength: 0, fillOpacity: 0 }}
          animate={{ pathLength: 1, fillOpacity: 1 }}
          transition={{
            pathLength: { duration: DRAW_S, ease: [0.65, 0, 0.35, 1] },
            fillOpacity: { delay: DRAW_S, duration: FILL_S, ease: OVERLAY_EASE },
          }}
        />
      </svg>
    </div>,
    document.body,
  );
}
