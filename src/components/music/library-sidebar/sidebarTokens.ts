import { createElement, type ComponentType } from "react";
import { BladeIcon } from "@/components/icons/blade/BladeIcon";
import type { BladeName } from "@/components/icons/blade/bladeShapes";
import type { LibraryView } from "../musicLibrarySidebar";

type ViewIconProps = { size?: number; className?: string };

const blade = (name: BladeName) => (props: ViewIconProps) => createElement(BladeIcon, { name, ...props });

export const LIBRARY_VIEW_ICONS: Record<LibraryView, ComponentType<ViewIconProps>> = {
  list: blade("view-list"),
  compact: blade("view-compact"),
  wall: blade("view-grid"),
  banners: blade("view-banners"),
};

export const LIBRARY_SORT_MENU_WIDTH = 236;

/** Rail cover boxes; the lifted drag chip reuses them so a picked-up cover keeps its size. */
export const RAIL_COVER: Record<LibraryView, string> = {
  list: "w-12 h-12 rounded-md",
  compact: "w-8 h-8 rounded-[4px]",
  wall: "rf-lib-tile-art w-[60px] h-[60px] rounded-[8px]",
  banners: "w-10 h-10 rounded-[8px]",
};
