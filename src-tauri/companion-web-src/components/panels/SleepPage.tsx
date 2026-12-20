import { SLEEP_MINUTES, type SleepChoice, type SleepTimer } from "../sidebar/sleepTimer";
import { PanelPage } from "./PanelPage";

const CHOICES: { choice: SleepChoice; label: string }[] = [
  ...SLEEP_MINUTES.map((n) => ({ choice: n as SleepChoice, label: `${n} minutes` })),
  { choice: "track", label: "End of this track" },
  { choice: "off", label: "Off" },
];

export function SleepPage({ sleep, onBack }: { sleep: SleepTimer; onBack: () => void }) {
  return (
    <PanelPage title="Sleep timer" sub={sleep.on ? sleep.label : "Pauses playback on this phone when it runs out"} onBack={onBack}>
      <div className="ph-panel-list">
        {CHOICES.map((c) => (
          <button
            key={String(c.choice)}
            type="button"
            className="ph-panel-row"
            aria-pressed={sleep.picked === c.choice}
            onClick={() => {
              sleep.set(c.choice);
              if (c.choice === "off") onBack();
            }}
          >
            {c.label}
          </button>
        ))}
      </div>
    </PanelPage>
  );
}
