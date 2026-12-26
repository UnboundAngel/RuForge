import { Waves, Brain } from "@/components/icons/blade/icons";

export type HomeFilter = "all" | "relax" | "focus";

export const HOME_FILTERS: {
  id: HomeFilter;
  label: string;
  icon: typeof Waves | null;
  accent: string;
  accentBg: string;
  accentBgMuted: string;
}[] = [
  {
    id: "all",
    label: "All",
    icon: null,
    accent: "var(--music-text-primary)",
    accentBg: "var(--music-text-primary)",
    accentBgMuted: "#2a2a2a",
  },
  {
    id: "relax",
    label: "Relax",
    icon: Waves,
    accent: "#6ec4dc",
    accentBg: "#357d92",
    accentBgMuted: "#1e3d45",
  },
  {
    id: "focus",
    label: "Focus",
    icon: Brain,
    accent: "#d4b65a",
    accentBg: "#9a8044",
    accentBgMuted: "#3d3520",
  },
];
