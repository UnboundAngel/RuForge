import type { CSSProperties } from "react";
import { useReducedMotion } from "motion/react";
import "./whatsNewSnow.css";

const FLAKE_COUNT = 34;

// Seeded so the flakes keep their places across renders and reopenings.
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const FLAKES = (() => {
  const rand = seeded(1225);
  return Array.from({ length: FLAKE_COUNT }, () => {
    const size = 1.5 + rand() * 2.5;
    const duration = 7 + rand() * 7;
    return {
      size,
      left: rand() * 100,
      opacity: 0.35 + (size / 4) * 0.55,
      duration,
      // Negative delays start every flake mid-fall, so the dialog opens on snow already coming down.
      delay: -rand() * duration,
      drift: (rand() - 0.5) * 36,
      rest: rand() * 190,
    };
  });
})();

/** Christmas backdrop for the What's new dialog: a warm wash and light snow behind the header and cards. */
export function WhatsNewSnow() {
  const reduced = useReducedMotion();
  return (
    <>
      <span className="rf-wn-xmas-wash absolute inset-x-0 top-0" />
      <span className="rf-wn-snow absolute inset-x-0 top-0">
        {FLAKES.map((f, i) => (
          <span
            key={i}
            className={reduced ? "rf-wn-flake rf-wn-flake-still" : "rf-wn-flake"}
            style={
              {
                left: `${f.left}%`,
                width: f.size,
                height: f.size,
                opacity: f.opacity,
                animationDuration: `${f.duration}s`,
                animationDelay: `${f.delay}s`,
                "--rf-flake-drift": `${f.drift}px`,
                "--rf-flake-rest": `${f.rest}px`,
              } as CSSProperties
            }
          />
        ))}
      </span>
    </>
  );
}
