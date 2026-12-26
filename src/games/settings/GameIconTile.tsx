import { memo } from "react";
import { Gamepad2 } from "@/components/icons/blade/icons";
import { cn } from "../../lib/utils";

/** Exe icon in a well, or a gamepad until RuForge has seen the game run. */
export const GameIconTile = memo(function GameIconTile({
  src,
  size = "md",
  dim = false,
}: {
  src?: string | null;
  size?: "sm" | "md";
  dim?: boolean;
}) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden bg-[color:var(--rf-set-well)] transition-opacity",
        size === "md" ? "h-10 w-10 rounded-xl" : "h-8 w-8 rounded-lg",
        dim && "opacity-45",
      )}
      aria-hidden
    >
      {src ? (
        <img
          src={src}
          alt=""
          draggable={false}
          className={size === "md" ? "h-7 w-7" : "h-6 w-6"}
        />
      ) : (
        <Gamepad2 size={size === "md" ? 18 : 15} className="text-stone-500" />
      )}
    </span>
  );
});
