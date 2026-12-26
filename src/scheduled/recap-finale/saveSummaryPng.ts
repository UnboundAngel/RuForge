import { invokeScheduled } from "@/lib/scheduled/status";

/** Rust opens the save dialog itself; resolves with the saved path, or null when cancelled. */
export function saveSummaryPng(canvas: HTMLCanvasElement, year: number): Promise<string | null> {
  const pngBase64 = canvas.toDataURL("image/png").slice("data:image/png;base64,".length);
  return invokeScheduled<string | null>("recap-finale", "save_summary_png", { year, pngBase64 });
}
