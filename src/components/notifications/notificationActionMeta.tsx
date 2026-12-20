import type { ReactNode } from "react";
import { Icon as Iconify } from "@iconify/react";
import { Download, ExternalLink, FolderOpen, HardDrive, LogIn, Play, RotateCcw, Trophy } from "lucide-react";
import { POLL_PICK_ACTIONS, type NotificationActionId, type PollPickAction } from "@/notifications/types";

const PICK_META = Object.fromEntries(
  POLL_PICK_ACTIONS.map((a) => [a, { tooltip: "Vote", icon: (s: number) => <ExternalLink size={s} strokeWidth={2.25} /> }]),
) as Record<PollPickAction, { tooltip: string; icon: (size: number) => ReactNode }>;

export const ACTION_META: Record<NotificationActionId, { tooltip: string; icon: (size: number) => ReactNode }> = {
  queue: { tooltip: "Add to download queue", icon: (s) => <Download size={s} strokeWidth={2.25} /> },
  "open-explorer": {
    tooltip: "Open in Explorer",
    icon: (s) => <Iconify icon="tabler:brand-youtube" width={s + 1} height={s + 1} />,
  },
  play: { tooltip: "Play", icon: (s) => <Play size={s} strokeWidth={2.25} className="fill-current" /> },
  "show-in-folder": { tooltip: "Show in folder", icon: (s) => <FolderOpen size={s} strokeWidth={2.25} /> },
  retry: { tooltip: "Retry download", icon: (s) => <RotateCcw size={s} strokeWidth={2.25} /> },
  "sign-in": { tooltip: "Sign in to YouTube and retry", icon: (s) => <LogIn size={s} strokeWidth={2.25} /> },
  "open-storage-settings": { tooltip: "Open storage settings", icon: (s) => <HardDrive size={s} strokeWidth={2.25} /> },
  "resume-queue": { tooltip: "Resume downloads", icon: (s) => <Play size={s} strokeWidth={2.25} className="fill-current" /> },
  "open-link": { tooltip: "Open", icon: (s) => <ExternalLink size={s} strokeWidth={2.25} /> },
  "open-achievements": { tooltip: "Open in Achievements", icon: (s) => <Trophy size={s} strokeWidth={2.25} /> },
  ...PICK_META,
};

export const sideButtonClass =
  "flex h-7 w-7 items-center justify-center rounded-full text-stone-500 transition-colors duration-150 hover:bg-white/[0.07] hover:text-stone-100 focus-visible:bg-white/[0.07] focus-visible:text-stone-100 focus-visible:outline-none";
