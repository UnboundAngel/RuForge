import { useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { useHotkeyLabel } from "@/hooks/useHotkeys";
import { ToolsInstallRing, ToolsRailIcon } from "./ToolsInstallRing";
import { useToolsRailTooltip } from "./downloaderState";
import { DownloadRailGlyph } from "./DownloadRailGlyph";
import { RailQueueBadge } from "./RailQueueBadge";
import { useDownloadRailView } from "./useDownloadRailView";

type VideoDownloadRailButtonProps = {
  overlayOpen: boolean;
  disabled?: boolean;
  onToggle: () => void;
};

export function VideoDownloadRailButton({
  overlayOpen,
  disabled,
  onToggle,
}: VideoDownloadRailButtonProps) {
  const downloadKey = useHotkeyLabel("library.toggleDownloader") ?? undefined;
  const toolsTooltip = useToolsRailTooltip();
  const reduce = useReducedMotion() ?? false;
  const { hasWork, title, count, badgeMode, glyph } = useDownloadRailView();
  const showChip = hasWork && !overlayOpen;
  const idleLabel = toolsTooltip ?? "Download";

  return (
    <div className="relative">
      <button
        type="button"
        data-rail-tab="downloader"
        data-tip-anchor="downloads"
        data-tooltip={showChip ? "Expand downloads" : idleLabel}
        data-tooltip-side="right"
        data-tooltip-shortcut={showChip || !toolsTooltip ? downloadKey : undefined}
        onClick={onToggle}
        disabled={disabled}
        aria-label={showChip ? `${title}. Expand preview.` : idleLabel}
        aria-current={overlayOpen ? "page" : undefined}
        className={cn(
          "group/rail relative flex h-[var(--rf-rail-btn)] w-[var(--rf-rail-btn)] items-center justify-center rounded-xl transition-colors duration-150",
          overlayOpen
            ? "text-[color:var(--accent)]"
            : "text-stone-500 hover:text-stone-200",
        )}
      >
        {overlayOpen ? (
          <span
            className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-[color:var(--accent)]"
            aria-hidden
          />
        ) : null}
        <DownloadRailGlyph {...glyph} hidden={overlayOpen} reduce={reduce}>
          <ToolsInstallRing />
          <ToolsRailIcon />
        </DownloadRailGlyph>
      </button>
      {showChip ? <RailQueueBadge count={count} mode={badgeMode} /> : null}
    </div>
  );
}
