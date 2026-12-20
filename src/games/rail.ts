import type { ActiveTab } from "@/store/types";
import type { RadialNavIconId } from "@/components/navigation/RadialNavIcon";
import type { RadialNavAction } from "@/lib/radialNavItems";

export type GamesRailItem = {
  id: ActiveTab;
  iconId: RadialNavIconId;
  label: string;
  radial: {
    id: string;
    label: string;
    iconId: RadialNavIconId;
    action: RadialNavAction;
  };
};

export const GAMES_RAIL_ITEM: GamesRailItem | null = {
  id: "games",
  iconId: "games",
  label: "Games",
  radial: {
    id: "games",
    label: "Games",
    iconId: "games",
    action: { kind: "tab", tab: "games" },
  },
};
