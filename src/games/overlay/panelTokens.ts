import { cn } from "@/lib/utils";
import { Play, Download, Bell, PictureInPicture2, Gamepad2, PinLine, Pin, Replay10, Forward10, Pause, SkipForward, type IconType } from "@/components/icons/blade/icons";

export const PANEL_ICONS = {
  nowPlaying: Play,
  downloads: Download,
  notifications: Bell,
  glance: PictureInPicture2,
  noGame: Gamepad2,
  pin: PinLine,
  pinFilled: Pin,
  seekBack: Replay10,
  seekForward: Forward10,
  play: Play,
  pause: Pause,
  next: SkipForward,
} satisfies Record<string, IconType>;

export const pinIcon = (pinned: boolean) => PANEL_ICONS[pinned ? "pinFilled" : "pin"];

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
