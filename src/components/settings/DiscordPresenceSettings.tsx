import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useState } from "react";

import { noteDiscordSectionVisible } from "@/lib/onboardingConditions";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { BrandIcon } from "../icons/BrandIcon";
import { SettingSwitch } from "./SettingSwitch";
import { SettingsSection } from "./settingsChrome";

type DiscordConnection = "disabled" | "disconnected" | "connected";

/** Rust retries the pipe on its own and pings (no payload) when its state changes; this mirrors it. */
function useDiscordConnection(): DiscordConnection | null {
  const [connection, setConnection] = useState<DiscordConnection | null>(null);
  useEffect(() => {
    let live = true;
    const read = () =>
      void invoke<DiscordConnection>("discord_rpc_status")
        .then((next) => live && setConnection(next))
        .catch(() => live && setConnection(null));
    read();
    const unlisten = listen("discord-rpc-status", read);
    return () => {
      live = false;
      void unlisten.then((off) => off());
    };
  }, []);
  return connection;
}

const DESCRIPTION: Record<DiscordConnection, string> = {
  disabled: "Lets your Discord friends see what you're watching or listening to.",
  connected: "Connected to Discord. Your friends can see what you're watching or listening to.",
  disconnected: "Waiting for Discord. Open the Discord app and it connects on its own.",
};

function useReportDiscordSectionVisible(): void {
  useEffect(() => {
    const row = document.querySelector('[data-tip-anchor="discord"]');
    if (!row) return;
    const observer = new IntersectionObserver(([entry]) => noteDiscordSectionVisible(!!entry?.isIntersecting), {
      threshold: 0.9,
    });
    observer.observe(row);
    return () => {
      observer.disconnect();
      noteDiscordSectionVisible(false);
    };
  }, []);
}

export function DiscordPresenceSettings() {
  const on = useRuforgeStore((s) => s.settings.discordPresenceEnabled);
  const titles = useRuforgeStore((s) => s.settings.discordPresenceShowTitles);
  const connection = useDiscordConnection();
  useReportDiscordSectionVisible();

  return (
    <SettingsSection title="Discord" icon={<BrandIcon name="discord" size={20} />}>
      <SettingSwitch
        setting="discordPresenceEnabled"
        anchor="discord"
        title="Show activity on Discord"
        description={DESCRIPTION[(on && connection) || "disabled"]}
      />
      <SettingSwitch
        setting="discordPresenceShowTitles"
        title="Include media titles"
        description="Shows the real song or video name, with a button to open it on YouTube."
        disabled={!on}
      />
      <SettingSwitch
        setting="discordPresenceShowCovers"
        title="Show covers"
        description="Shows the album cover or video thumbnail next to your activity."
        disabled={!on || !titles}
      />
      <SettingSwitch
        setting="discordPresenceShowBrowsing"
        title="Include browsing status"
        description="Also shows when you're browsing, not just watching, listening or downloading."
        disabled={!on}
      />
    </SettingsSection>
  );
}
