import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";

/** App UI drawn in the page that a YouTube surface would paint over. */
type NativeSurfaceCover = "popover" | "radial" | "overlay";

type NativeSurfaceCoverState = {
  /** While non-empty the active YouTube surface hides without the leave pause. */
  coveredBy: readonly NativeSurfaceCover[];
};

const useNativeSurfaceCoverStore = keepAcrossHmr(import.meta.hot, () =>
  create<NativeSurfaceCoverState>(() => ({ coveredBy: [] })),
);

export function setNativeSurfaceCoveredBy(cover: NativeSurfaceCover, covered: boolean): void {
  const { coveredBy } = useNativeSurfaceCoverStore.getState();
  if (coveredBy.includes(cover) === covered) return;
  useNativeSurfaceCoverStore.setState({
    coveredBy: covered ? [...coveredBy, cover] : coveredBy.filter((c) => c !== cover),
  });
}

export function useNativeSurfaceCovered(): boolean {
  return useNativeSurfaceCoverStore((s) => s.coveredBy.length > 0);
}
