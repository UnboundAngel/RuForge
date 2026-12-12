import type { RefObject } from "react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { cn } from "@/lib/utils";
import { FadePresence } from "@/components/motion/PageSwap";
import { MusicQuickPopover } from "@/components/music/MusicQuickPopover";
import { revealAnchor } from "@/components/whats-new/revealAnchor";
import { SettingsButton } from "../SettingsButton";
import { EqCompareButton } from "./EqCompareButton";
import { EqCurveEditor } from "./EqCurveEditor";
import { EqStrengthSlider } from "./EqStrengthSlider";
import { EqPresetPicker } from "./EqPresetMenu";
import { useEqualizerControls } from "./useEqualizerControls";
import { hideInPlace } from "./hideInPlace";

const WIDTH = 340;
const CURVE_H = 92;

function openEqualizerSettings(): void {
  const s = useRuforgeStore.getState();
  s.setSettingsTab("playback");
  s.openSettings();
  revealAnchor("equalizer");
}

/** The equalizer from the player bar: the same controls as Settings > Playback, one click from the song. */
export function EqQuickPopover({
  open,
  onClose,
  anchorRef,
}: {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<HTMLElement | null>;
}) {
  const c = useEqualizerControls();

  return (
    <MusicQuickPopover
      open={open}
      onClose={onClose}
      anchorRef={anchorRef}
      title="Equalizer"
      enabled={c.eq.enabled}
      onEnabledChange={c.setEnabled}
      width={WIDTH}
    >
      <div className="flex items-center gap-2">
        <EqPresetPicker value={c.eq.preset} label={c.label} onPick={c.pick} theme="music" />
        <span className="flex-1" />
        <EqCompareButton {...hideInPlace(c.eq.enabled && c.audible)} />
      </div>
      <div className="-mx-4 mt-3 h-px bg-white/[0.08]" aria-hidden />
      {/* A custom curve has no strength, so the row leaves instead of holding an empty gap. */}
      <FadePresence show={c.scalable} className="pt-3">
        <EqStrengthSlider value={c.eq.level} onChange={c.setLevel} thumbFill="var(--music-menu-fill)" />
      </FadePresence>
      <EqCurveEditor
        className={cn("pt-3 transition-opacity duration-200", !c.eq.enabled && "opacity-50")}
        height={CURVE_H}
        gains={c.gains}
        onDraft={c.draft}
        onCommit={c.commit}
      />
      <div className="flex items-center justify-between pt-3">
        <SettingsButton onClick={c.reset} {...hideInPlace(c.canReset)}>
          Reset
        </SettingsButton>
        <button
          type="button"
          onClick={() => {
            onClose();
            openEqualizerSettings();
          }}
          className="rounded-lg px-2 py-1 text-[12.5px] font-medium text-stone-400 transition-colors hover:text-stone-100"
        >
          More in Settings
        </button>
      </div>
    </MusicQuickPopover>
  );
}
