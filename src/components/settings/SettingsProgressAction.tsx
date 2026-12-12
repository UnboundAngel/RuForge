import type { ReactNode } from "react";
import { motion } from "motion/react";
import { ProgressBar } from "../ui/ProgressBar";
import { SettingsButton } from "./SettingsButton";

/** Row control for tool installs and updates: a progress bar that grows in above the action button. */
export function SettingsProgressAction({
  percent,
  busy,
  onClick,
  children,
}: {
  percent: number | null | undefined;
  busy: boolean;
  onClick?: () => void;
  /** Button label; omit it to show only progress. */
  children?: ReactNode;
}) {
  return (
    <motion.div layout className="flex min-w-[140px] flex-col items-end gap-2">
      {typeof percent === "number" ? (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="w-full">
          <ProgressBar percent={percent} />
        </motion.div>
      ) : null}
      {children ? (
        <SettingsButton disabled={busy} onClick={onClick && (() => onClick())}>
          {children}
        </SettingsButton>
      ) : null}
    </motion.div>
  );
}
