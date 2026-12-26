import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { type IconType } from "@/components/icons/blade/icons";


export function PanelIcon({
  name: Glyph,
  size = 16,
  className,
}: {
  name: IconType;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cn("inline-grid shrink-0 place-items-center leading-none", className)}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <Glyph size={size} className="block" />
    </span>
  );
}

export function EmptyState({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <div className="grid h-full w-full place-items-center px-3">
      <div className="flex flex-col items-center gap-2.5 text-center">
        <div className="grid h-11 w-11 place-items-center rounded-[14px] bg-[color:var(--rf-well-raised)] text-stone-500">
          {icon}
        </div>
        <p className="m-0 text-[12px] font-medium leading-snug text-stone-500">{label}</p>
      </div>
    </div>
  );
}
