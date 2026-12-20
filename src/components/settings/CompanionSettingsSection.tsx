import React, { useCallback, useEffect, useState } from "react";
import { SettingsDescription } from "./settingsDescription";
import { SettingItem, SettingsSection } from "./settingsChrome";
import { SettingsActionRow, SettingsButtonGroup } from "./SettingsButton";
import { invoke } from "@tauri-apps/api/core";
import { openExternalUrl } from "@/lib/openExternal";
import { useRuforgeStore } from "../../store/ruforgeStore";
import { Switch } from "../ui/Switch";
import {
  CompanionPairingModal,
  type CompanionQrPayload,
} from "./CompanionPairingModal";

const KEYWORDS = "mobile app browser companion phone iphone pair qr tailscale";

type CompanionStatus = {
  running: boolean;
  port: number;
  browserUrl: string | null;
  lanIp: string | null;
  lanReachable: boolean;
  phoneUrl: string | null;
  sessionCount: number;
};

export const CompanionSettingsSection: React.FC<{ active: boolean }> = ({ active }) => {
  const settings = useRuforgeStore((s) => s.settings);
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
  const notify = useRuforgeStore((s) => s.notify);

  const [status, setStatus] = useState<CompanionStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [pairing, setPairing] = useState<CompanionQrPayload | null>(null);
  const [qrOpen, setQrOpen] = useState(false);

  const refreshStatus = useCallback(async () => {
    try {
      setStatus(await invoke<CompanionStatus>("companion_status"));
    } catch {
      setStatus(null);
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    void refreshStatus();
    const id = window.setInterval(() => void refreshStatus(), 5000);
    return () => window.clearInterval(id);
  }, [active, refreshStatus]);

  const mintPairing = useCallback(async () => {
    const payload = await invoke<CompanionQrPayload>("companion_qr_payload");
    setPairing(payload);
    return payload;
  }, []);

  /** Runs one server request with the controls disabled; a string error from Rust is shown as is. */
  const runBusy = (fallback: string, work: () => Promise<unknown>) => () => {
    setBusy(true);
    void work()
      .catch((e) => notify(typeof e === "string" ? e : fallback))
      .finally(() => setBusy(false));
  };

  const handleToggle = runBusy("Companion server request failed.", async () => {
    if (status?.running) {
      await invoke("companion_stop");
      setPairing(null);
      setQrOpen(false);
    } else {
      await invoke("companion_start");
    }
    await refreshStatus();
  });

  const handleRefreshPairing = runBusy("Could not mint pairing link.", async () => {
    await mintPairing();
    notify("Pairing link refreshed.");
  });

  // Links work once, so every copy mints a fresh one rather than reusing one Open in web spent.
  const handleCopyFreshLink = runBusy("Could not copy pairing link.", async () => {
    const payload = await mintPairing();
    await navigator.clipboard.writeText(payload.url);
    notify("Pairing link copied. It works once, for 2 minutes.");
  });

  const handleOpenWeb = runBusy("Could not open companion link.", async () => {
    await openExternalUrl((pairing ?? (await mintPairing())).url);
  });

  const handleShowQr = runBusy("Could not show pairing QR.", async () => {
    await mintPairing();
    setQrOpen(true);
  });

  const handleCopyUrl = () => {
    if (!pairing?.url) return;
    navigator.clipboard.writeText(pairing.url).then(
      () => notify("Pairing link copied."),
      () => notify("Could not copy pairing link."),
    );
  };

  const handleOpenLocal = () => {
    if (!pairing?.url) return;
    openExternalUrl(pairing.url).catch(() => notify("Could not open companion link."));
  };

  const running = status?.running === true;
  const acked = settings.companionServerDisclosureAcknowledged === true;
  const statusLine = running
    ? `${status?.browserUrl ?? `http://localhost:${status?.port ?? "?"}`} (${status?.sessionCount ?? 0} paired)`
    : "Stopped";

  const introLong = `When on, RuForge runs a small server on this PC only (127.0.0.1), so a browser can play what you already downloaded. Nothing reaches your Wi-Fi or the internet. For your phone, install Tailscale on this PC and the phone, run tailscale serve --bg ${status?.port ?? 8787} once on this PC, then Pair a phone.`;
  const phoneLine = status?.phoneUrl
    ? `Phone address: ${status.phoneUrl}`
    : "Tailscale is off on this PC, so the QR code only works on this PC.";

  return (
    <SettingsSection
      title="Mobile app"
      keywords={KEYWORDS}
      intro={
        <>
          <p>Play your downloads on your phone, or in a browser on this PC.</p>
          <SettingsDescription description={introLong} />
        </>
      }
    >
      {!acked ? (
        <SettingsActionRow
          title="Turn on the mobile app"
          description="Read the note above first, then the controls show up."
          keywords={KEYWORDS}
          action="I understand"
          onAction={() => void updateSetting("companionServerDisclosureAcknowledged", true)}
        />
      ) : (
        <>
          <SettingItem
            title="Mobile app server"
            description={statusLine}
            keywords={KEYWORDS}
            control={
              <Switch
                checked={running}
                disabled={busy}
                onChange={handleToggle}
                label={running ? "Stop the mobile app server" : "Start the mobile app server"}
              />
            }
          />
          {running ? (
            <>
              <SettingItem
                title="On this PC"
                description="Open it in your browser, or copy a one-time link."
                keywords={KEYWORDS}
                control={
                  <SettingsButtonGroup
                    disabled={busy}
                    actions={[
                      ["Open in web", handleOpenWeb],
                      ["Copy link", handleCopyFreshLink],
                    ]}
                  />
                }
              />
              <SettingItem
                title="On your phone"
                description={phoneLine}
                keywords={KEYWORDS}
                control={
                  <SettingsButtonGroup
                    disabled={busy}
                    actions={[
                      ["Pair a phone", handleShowQr],
                      ["Refresh link", handleRefreshPairing],
                    ]}
                  />
                }
              />
            </>
          ) : null}
        </>
      )}
      <CompanionPairingModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        pairing={pairing}
        busy={busy}
        onRefresh={handleRefreshPairing}
        onCopyLink={handleCopyUrl}
        onOpenLocal={handleOpenLocal}
      />
    </SettingsSection>
  );
};
