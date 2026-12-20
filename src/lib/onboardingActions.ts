import { revealAnchor } from "@/components/whats-new/revealAnchor";
import { useRuforgeStore } from "@/store/ruforgeStore";

/** What clicking a guide beat does for the user, so the island never just points at a place. */
export const ONBOARDING_ACTIONS = {
  "open-settings": {
    hint: "Click to open Settings",
    run: () => useRuforgeStore.getState().openSettings(),
  },
  "discord-section": {
    hint: "Click to show me",
    run: () => {
      const s = useRuforgeStore.getState();
      s.setSettingsTab("general");
      s.openSettings();
      revealAnchor("discord");
    },
  },
} as const;

export type OnboardingActionId = keyof typeof ONBOARDING_ACTIONS;
