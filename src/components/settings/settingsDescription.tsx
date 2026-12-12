import React from "react";
import { Icon } from "@iconify/react";

/** Longer descriptions fold into a More info tooltip. */
const ALWAYS_SHOW_MAX = 88;

type SettingsDescriptionProps = {
  description: string;
  className?: string;
  /** Parent collapsed (e.g. tree hidden): dismiss hover tooltip. */
  forceClose?: boolean;
};

export const SettingsDescription: React.FC<SettingsDescriptionProps> = ({
  description,
  className = "",
  forceClose = false,
}) => {
  const trimmed = description.trim();
  if (!trimmed) return null;

  if (trimmed.length <= ALWAYS_SHOW_MAX) {
    return <p className={`text-[12px] text-stone-500 leading-snug max-w-md ${className}`}>{trimmed}</p>;
  }

  return (
    <div className={`relative inline-flex items-center gap-1.5 ${className}`}>
      <button
        type="button"
        aria-label="More info"
        data-tooltip={forceClose ? undefined : trimmed}
        className="inline-flex items-center gap-1.5 rounded-md p-0.5 text-stone-500 transition-colors hover:text-stone-300 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[color:color-mix(in_srgb,var(--accent),transparent_45%)]"
      >
        <Icon icon="mdi:information-variant-circle-outline" width={16} height={16} />
        <span className="text-[10px] text-stone-600">More info</span>
      </button>
    </div>
  );
};
