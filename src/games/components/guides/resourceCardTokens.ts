import { ArrowUpRight, PictureInPicture2 } from "@/components/icons/blade/icons";
import { cn } from "@/lib/utils";

export const OPEN_MODE = {
  glance: { Icon: PictureInPicture2, action: "Open in glance", tip: "Opens over RuForge, so you stay where you were" },
  browser: { Icon: ArrowUpRight, action: "Open in browser", tip: "Opens in your default browser" },
} as const;

export const CARD_SURFACE = "bg-[color:var(--rf-well-raised)]";

export const RESOURCE_CARD_CLASS = cn(
  "relative flex min-w-0 flex-col overflow-hidden rounded-[18px] text-left",
  CARD_SURFACE,
);
