import { CloudDownload, CloudDownloadLine } from "@/components/icons/blade/icons";

/** Solid while auto-save is on, hollow while off. */
export function AutoSaveCloud({ on, size }: { on: boolean; size: number }) {
  const Cloud = on ? CloudDownload : CloudDownloadLine;
  return <Cloud size={size} />;
}
