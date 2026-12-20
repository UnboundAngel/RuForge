import { cn } from "@/lib/utils";

/** Same rounded Material Symbols / titlebar bell set the rest of the app uses. */
export const PANEL_ICONS = {
  nowPlaying: "material-symbols:play-circle-rounded",
  downloads: "material-symbols:download-rounded",
  notifications: "tabler:bell",
  glance: "material-symbols:picture-in-picture-alt-rounded",
  noGame: "material-symbols:sports-esports-rounded",
  pin: "material-symbols:keep",
  pinFilled: "material-symbols:keep",
  seekBack: "material-symbols:replay-10-rounded",
  seekForward: "material-symbols:forward-10-rounded",
  play: "material-symbols:play-arrow-rounded",
  pause: "material-symbols:pause-rounded",
  next: "material-symbols:skip-next-rounded",
} as const;

export function iconBtn(className = "") {
  return cn(
    "inline-grid h-8 w-8 place-items-center rounded-[10px] bg-[color:var(--rf-well-raised)] text-stone-200 leading-none transition-colors hover:bg-[color:var(--rf-field)] hover:text-white active:scale-[0.97]",
    className,
  );
}

export function rowBtn(className = "") {
  return cn(
    "w-full rounded-[12px] bg-[color:var(--rf-well-raised)] px-2.5 py-2 text-left transition-colors hover:bg-[color:var(--rf-field)]",
    className,
  );
}
