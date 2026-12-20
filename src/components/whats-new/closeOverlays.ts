import { setNotificationPopoverOpen } from "@/notifications/notificationCenterStore";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useSystemCenterStore } from "../system-center/systemCenterStore";

let held: "settings" | "downloader" | null = null;

/** Every full-screen layer a card's target could end up hidden behind; each card calls this before it navigates. */
export function closeOverlays(): void {
  held = null;
  const s = useRuforgeStore.getState();
  s.closeSettings();
  s.closeDownloader();
  useSystemCenterStore.getState().hide();
  setNotificationPopoverOpen(false);
}

/** The notes open over Settings or the downloader: put it away so folding the dialog does not reveal it again. */
export function holdOverlays(): void {
  const s = useRuforgeStore.getState();
  held = s.settingsOpen ? "settings" : s.downloaderOpen ? "downloader" : null;
  s.closeSettings();
  s.closeDownloader();
}

/** A real close of the notes (X, Got it, the pill's X) brings back what they covered, unless a card navigated away. */
export function restoreOverlays(): void {
  const s = useRuforgeStore.getState();
  if (held === "settings" && !s.downloaderOpen) s.openSettings();
  else if (held === "downloader" && !s.settingsOpen) s.openDownloader();
  held = null;
}
