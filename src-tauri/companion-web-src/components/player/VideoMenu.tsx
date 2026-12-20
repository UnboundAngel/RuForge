import { AnimatePresence, m } from "motion/react";
import { DUR, FADE_OUT, IOS_EASE } from "../../motion";
import { Check, ChevronRight, ChevronLeft, Lock, Repeat1, RfIcon } from "../icons";
import { stop } from "./stop";

export type SettingsPage = "main" | "speed";

type Props = {
  menu: SettingsPage | null;
  speed: number;
  speeds: readonly number[];
  loop: boolean;
  sbEnabled: boolean;
  hasSegments: boolean;
  onMenu: (page: SettingsPage | null) => void;
  onSpeed: (s: number) => void;
  onLoop: (on: boolean) => void;
  onSbEnabled: (on: boolean) => void;
  onLock: () => void;
};

export function VideoMenu({ menu, speed, speeds, loop, sbEnabled, hasSegments, onMenu, onSpeed, onLoop, onSbEnabled, onLock }: Props) {
  return (
    <AnimatePresence>
      {menu ? (
        <m.div
          key="menu"
          className="ph-vmenu-scrim"
          onClick={(e) => { stop(e); onMenu(null); }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: FADE_OUT }}
          transition={{ duration: DUR.menuDim }}
        >
          <m.div
            className="ph-vmenu"
            role="dialog"
            aria-label="Player settings"
            onClick={stop}
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96, transition: { duration: DUR.menuClose, ease: IOS_EASE } }}
            transition={{ duration: DUR.menuOpen, ease: IOS_EASE }}
          >
            {menu === "main" ? (
              <>
                <button type="button" className="ph-vmenu-row" onClick={() => onMenu("speed")}>
                  <RfIcon name="gauge" size={20} />
                  <span className="ph-vmenu-label">Playback speed</span>
                  <span className="ph-vmenu-value">{speed === 1 ? "Normal" : `${speed}×`}</span>
                  <ChevronRight size={16} />
                </button>
                <button type="button" className="ph-vmenu-row" role="switch" aria-checked={loop} onClick={() => onLoop(!loop)}>
                  {loop ? <Repeat1 size={20} /> : <RfIcon name="loop" size={20} />}
                  <span className="ph-vmenu-label">Loop</span>
                  <span className="ph-vmenu-value">{loop ? "On" : "Off"}</span>
                </button>
                {hasSegments ? (
                  <button type="button" className="ph-vmenu-row" role="switch" aria-checked={sbEnabled} onClick={() => onSbEnabled(!sbEnabled)}>
                    <RfIcon name="next" size={20} />
                    <span className="ph-vmenu-label">Skip sponsors</span>
                    <span className="ph-vmenu-value">{sbEnabled ? "On" : "Off"}</span>
                  </button>
                ) : null}
                <button type="button" className="ph-vmenu-row" onClick={onLock}>
                  <Lock size={20} />
                  <span className="ph-vmenu-label">Lock screen</span>
                </button>
              </>
            ) : (
              <>
                <button type="button" className="ph-vmenu-row ph-vmenu-back" onClick={() => onMenu("main")}>
                  <ChevronLeft size={20} />
                  <span className="ph-vmenu-label">Playback speed</span>
                </button>
                <div className="ph-vmenu-list">
                  {speeds.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      className="ph-vmenu-row"
                      onClick={() => { onSpeed(sp); onMenu(null); }}
                      aria-pressed={sp === speed}
                    >
                      <span className="ph-vmenu-check">{sp === speed ? <Check size={18} strokeWidth={2.5} /> : null}</span>
                      <span className="ph-vmenu-label">{sp === 1 ? "Normal" : `${sp}×`}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </m.div>
        </m.div>
      ) : null}
    </AnimatePresence>
  );
}
