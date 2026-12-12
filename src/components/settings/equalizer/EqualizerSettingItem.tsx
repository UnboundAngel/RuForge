import { Switch } from "@/components/ui/Switch";
import { FadePresence } from "@/components/motion/PageSwap";
import { SearchableBlock, SettingItem } from "../settingsChrome";
import { SettingsButton } from "../SettingsButton";
import { EqCompareButton } from "./EqCompareButton";
import { EqCurveEditor } from "./EqCurveEditor";
import { EqLevelControl } from "./EqLevelControl";
import { EqPresetPicker } from "./EqPresetMenu";
import { useEqualizerControls } from "./useEqualizerControls";
import { hideInPlace } from "./hideInPlace";

const KEYWORDS = "equalizer eq sound style bass treble vocal preset loudness night mode quiet custom compare";

export function EqualizerSettingItem() {
  const c = useEqualizerControls();
  const { eq } = c;

  return (
    <>
      <SettingItem
        title="Equalizer"
        anchor="equalizer"
        keywords={KEYWORDS}
        description="Changes the tone of every song and video. Pick a style or drag the dots to make your own."
        active={eq.enabled}
        control={<Switch checked={eq.enabled} onChange={c.setEnabled} label="Equalizer" />}
      />
      <FadePresence show={eq.enabled}>
        <SearchableBlock keywords={`Equalizer ${KEYWORDS}`}>
          <div className="flex items-center gap-3 pb-3">
            <EqPresetPicker value={eq.preset} label={c.label} onPick={c.pick} />
            <EqLevelControl value={eq.level} onChange={c.setLevel} disabled={!c.scalable} />
            <span className="flex-1" />
            <EqCompareButton {...hideInPlace(c.audible)} />
            <SettingsButton onClick={c.reset} {...hideInPlace(c.canReset)}>
              Reset
            </SettingsButton>
          </div>
          <EqCurveEditor gains={c.gains} onDraft={c.draft} onCommit={c.commit} />
          <FadePresence show={c.compress}>
            <p className="pt-3 text-[12px] leading-relaxed text-stone-500">
              Night Mode also softens the loud parts, so you can keep the volume down.
            </p>
          </FadePresence>
        </SearchableBlock>
      </FadePresence>
    </>
  );
}
