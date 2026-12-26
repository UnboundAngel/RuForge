import type { MouseEvent, ReactNode } from "react";

import { BladeIcon } from "@/components/icons/blade/BladeIcon";
import { islandBtnClass } from "./islandButtonClass";

export function IslandIconButton({
  label,
  onClick,
  disabled,
  active,
  className,
  children,
}: {
  label: string;
  onClick?: (e: MouseEvent) => void;
  disabled?: boolean;
  active?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`pointer-events-auto ${islandBtnClass} ${active ? "text-[color:var(--accent)]" : ""} ${className ?? ""}`}
    >
      <span className="pointer-events-none">{children}</span>
    </button>
  );
}

export function CoverArtButton({
  src,
  onOpenPlayer,
}: {
  src: string | null;
  onOpenPlayer?: (e: MouseEvent) => void;
}) {
  return (
    <button
      type="button"
      className="group relative h-[52px] w-[52px] shrink-0 overflow-hidden rounded-xl"
      aria-label="Open player"
      onClick={(e) => {
        e.stopPropagation();
        onOpenPlayer?.(e);
      }}
    >
      {src ? (
        <img src={src} alt="" className="pointer-events-none h-full w-full scale-110 object-cover" />
      ) : (
        <div className="pointer-events-none h-full w-full bg-white/10" />
      )}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
        <BladeIcon name="expand" size={20} className="pointer-events-none text-white" />
      </div>
    </button>
  );
}
