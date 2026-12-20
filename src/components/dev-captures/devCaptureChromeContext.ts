import { createContext, useContext } from "react";
import type { DevCaptureEntry } from "@/lib/devCapturesTypes";
import type { DevCaptureDelivery, DevCaptureIslandResult } from "./DevCaptureChromeProvider";

export type DevCaptureChromeContextValue = {
  captureFromTrigger: (
    fromRect: DOMRect,
    screenLabel: string,
    delivery?: DevCaptureDelivery,
  ) => Promise<DevCaptureEntry | DevCaptureIslandResult | null>;
  capturing: boolean;
  hasLastCapture: boolean;
  openLastCapture: () => Promise<void>;
  openCapture: (entry: DevCaptureEntry) => void;
  goToDevCaptures: () => void;
};

export const DevCaptureChromeContext = createContext<DevCaptureChromeContextValue | null>(
  null,
);

export function useDevCaptureChrome(): DevCaptureChromeContextValue {
  const ctx = useContext(DevCaptureChromeContext);
  if (!ctx) {
    throw new Error("useDevCaptureChrome must be used within DevCaptureChromeProvider");
  }
  return ctx;
}
