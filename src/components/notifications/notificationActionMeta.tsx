import type { ReactNode } from "react";
import {
  Download,
  ExternalLink,
  FolderOpen,
  HardDrive,
  LogIn,
  Play,
  RotateCcw,
  Trophy,
} from "@/components/icons/blade/icons";
import { BrandIcon } from "@/components/icons/BrandIcon";
import { POLL_PICK_ACTIONS, type NotificationActionId, type PollPickAction } from "@/notifications/types";

const PICK_META = Object.fromEntries(
  POLL_PICK_ACTIONS.map((a) => [a, { tooltip: "Vote", icon: (s: number) => <ExternalLink size={s} /> }]),
) as Record<PollPickAction, { tooltip: string; icon: (size: number) => ReactNode }>;

export const ACTION_META: Record<NotificationActionId, { tooltip: string; icon: (size: number) => ReactNode }> = {
  queue: { tooltip: "Add to download queue", icon: (s) => <Download size={s} /> },
  "open-explorer": {
    tooltip: "Open in Explorer",
    icon: (s) => <BrandIcon name="youtubeoutline" size={s + 1} />,
  },
  play: { tooltip: "Play", icon: (s) => <Play size={s} /> },
  "show-in-folder": { tooltip: "Show in folder", icon: (s) => <FolderOpen size={s} /> },
  retry: { tooltip: "Retry download", icon: (s) => <RotateCcw size={s} /> },
  "sign-in": { tooltip: "Sign in to YouTube and retry", icon: (s) => <LogIn size={s} /> },
  "open-storage-settings": { tooltip: "Open storage settings", icon: (s) => <HardDrive size={s} /> },
  "resume-queue": { tooltip: "Resume downloads", icon: (s) => <Play size={s} /> },
  "open-link": { tooltip: "Open", icon: (s) => <ExternalLink size={s} /> },
  "open-achievements": { tooltip: "Open in Achievements", icon: (s) => <Trophy size={s} /> },
  "open-note": { tooltip: "Open", icon: (s) => <Play size={s} /> },
  ...PICK_META,
};

export const sideButtonClass =
  "flex h-7 w-7 items-center justify-center rounded-full text-stone-500 transition-colors duration-150 hover:bg-white/[0.07] hover:text-stone-100 focus-visible:bg-white/[0.07] focus-visible:text-stone-100 focus-visible:outline-none";
