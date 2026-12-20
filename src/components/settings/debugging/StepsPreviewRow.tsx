import { Switch } from "../../ui/Switch";
import { SettingItem } from "../settingsChrome";
import { startStepsPreview, stopStepsPreview, useStepsPreview } from "@/components/steps/stepsPreview";
import { useRuforgeStore } from "@/store/ruforgeStore";

/** Replays a fresh install's Getting started menu with guessed timings, standing in for the real one while it is on. */
export function StepsPreviewRow() {
  const on = useStepsPreview((s) => s.on);

  return (
    <SettingItem
      title="Fresh Getting started menu"
      description="Closes Settings and swaps in the Getting started menu a new user sees. Tools plays a fake install (about 22 seconds); other steps tick off on click. Once all four are done it leaves like the real one and turns itself off. Nothing downloads and your real progress stays. Turn off to get yours back."
      keywords="onboarding steps setup tools getting started quest doodle shimmer preview fresh install"
      active={on}
      control={
        <Switch
          checked={on}
          onChange={() => {
            if (on) {
              stopStepsPreview();
              return;
            }
            startStepsPreview();
            useRuforgeStore.getState().closeSettings();
          }}
        />
      }
    />
  );
}
