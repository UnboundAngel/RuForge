import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";

export type SystemCenterTab = "home" | "version" | "health" | "storage" | "recovery";

/** Where the logo is drawn: in the title bar, or lifted out of it into the open panel (or in flight between). */
type LogoPlace = "bar" | "away";

/** A logo somewhere else on screen (What's new's poster) that flies into the panel in place of the title bar one. */
export type LogoOrigin = { rect: DOMRect; rotate: number; src: string };

type SystemCenterState = {
  open: boolean;
  tab: SystemCenterTab;
  logo: LogoPlace;
  /** True while a flying copy stands in for the panel's logo, so the real one waits for it to land. */
  heroHidden: boolean;
  /** Read once by the open flight; null means the title bar logo makes the trip. */
  origin: LogoOrigin | null;
  show: (tab?: SystemCenterTab, origin?: LogoOrigin) => void;
  hide: () => void;
  setTab: (tab: SystemCenterTab) => void;
  setLogo: (logo: LogoPlace, heroHidden?: boolean) => void;
};

export const useSystemCenterStore = keepAcrossHmr(import.meta.hot, () => create<SystemCenterState>((set) => ({
  open: false,
  tab: "home",
  logo: "bar",
  heroHidden: false,
  origin: null,
  show: (tab = "home", origin) => set({ open: true, tab, origin: origin ?? null }),
  hide: () => set({ open: false }),
  setTab: (tab) => set({ tab }),
  setLogo: (logo, heroHidden = false) => set({ logo, heroHidden }),
})));
