import { isWindowsPlatform } from "@/platformPaths";
import {
  SettingItem,
  SettingsSection,
} from "@/components/settings/settingsChrome";
import { SettingsButtonGroup, type SettingsButtonAction } from "@/components/settings/SettingsButton";
import { BrandIcon } from "@/components/icons/BrandIcon";
import { useGlanceAdblock } from "./useGlanceAdblock";

export function GlanceAdblockSettingsSection({ active }: { active: boolean }) {
  const glanceAdblock = useGlanceAdblock(active);
  if (!isWindowsPlatform()) return null;

  const { installed, busy } = glanceAdblock;
  const [install, installing] = installed ? ["Update", "Updating…"] : ["Install", "Installing…"];
  const actions: SettingsButtonAction[] = [
    ...(installed
      ? [[busy === "remove" ? "Removing…" : "Remove", () => void glanceAdblock.remove()] as const]
      : []),
    [busy === "install" ? installing : install, () => void glanceAdblock.install()],
  ];

  return (
    <SettingsSection title="Glance" keywords="ad blocker ublock origin lite ads guides">
      <SettingItem
        title="uBlock Origin Lite"
        icon={<BrandIcon name="ublockorigin" />}
        description={
          installed
            ? `Version ${installed} blocks ads and trackers on pages opened in glance. Update fetches the newest release from its GitHub page.`
            : "Glance already blocks known ad servers. Install uBlock Origin Lite from its GitHub releases for full ad and tracker blocking, including the empty boxes ads leave behind."
        }
        active={installed !== null}
        control={<SettingsButtonGroup disabled={busy !== null} actions={actions} />}
      />
    </SettingsSection>
  );
}
