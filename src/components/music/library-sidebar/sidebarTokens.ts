import { GalleryVerticalEnd, LayoutGrid, List, Rows3, type LucideIcon } from "lucide-react";
import type { LibraryView } from "../musicLibrarySidebar";

export const LIBRARY_VIEW_ICONS: Record<LibraryView, LucideIcon> = {
  list: List,
  compact: Rows3,
  wall: LayoutGrid,
  banners: GalleryVerticalEnd,
};

export const LIBRARY_SORT_MENU_WIDTH = 236;

/** Rail cover boxes; the lifted drag chip reuses them so a picked-up cover keeps its size. */
export const RAIL_COVER: Record<LibraryView, string> = {
  list: "w-12 h-12 rounded-md",
  compact: "w-8 h-8 rounded-[4px]",
  wall: "rf-lib-tile-art w-[60px] h-[60px] rounded-[8px]",
  banners: "w-10 h-10 rounded-[8px]",
};
