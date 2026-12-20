import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function NpCard({
  children,
  className,
  onClick,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  const style = {
    background: "var(--music-surface-raised)",
  } as const;
  const cls = cn(
    "w-full shrink-0 rounded-xl text-left overflow-hidden",
    onClick && "cursor-pointer transition-[filter] duration-150 hover:brightness-110",
    className,
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={cls} style={style}>
        {children}
      </button>
    );
  }
  return (
    <div className={cls} style={style}>
      {children}
    </div>
  );
}
