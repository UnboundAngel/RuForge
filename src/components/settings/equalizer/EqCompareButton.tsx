import { useEffect, useState, type ButtonHTMLAttributes, type KeyboardEvent } from "react";
import { compareEqualizer } from "@/playback/equalizer/eqDraftChannel";
import { SettingsButton } from "../SettingsButton";

// Not Space: that is play and pause everywhere, and would stop the song being compared.
const HOLD_KEY = "Enter";

/**
 * Hold to hear the song without the equalizer, at the loudness the equalizer plays it, so the
 * curve has to sound better rather than just louder. Any way the hold can end lets go.
 */
export function EqCompareButton(props: Pick<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "tabIndex" | "aria-hidden">) {
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!held) return;
    compareEqualizer(true);
    const release = () => setHeld(false);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("blur", release);
      compareEqualizer(false);
    };
  }, [held]);

  const onKey = (e: KeyboardEvent, down: boolean) => {
    if (e.key !== HOLD_KEY) return;
    e.preventDefault();
    if (!e.repeat) setHeld(down);
  };

  return (
    <SettingsButton
      aria-pressed={held}
      data-tooltip="Hold to hear the original at the same loudness"
      {...props}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setHeld(true);
      }}
      onPointerUp={() => setHeld(false)}
      onPointerCancel={() => setHeld(false)}
      onLostPointerCapture={() => setHeld(false)}
      onKeyDown={(e) => onKey(e, true)}
      onKeyUp={(e) => onKey(e, false)}
      onBlur={() => setHeld(false)}
    >
      {held ? "Original" : "Compare"}
    </SettingsButton>
  );
}
