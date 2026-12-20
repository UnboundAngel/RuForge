import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { FallbackImg } from "@/components/ui/FallbackImg";
import type { LucideIcon } from "lucide-react";
import { formatCommentLikes } from "./commentThreadUtils";

export function CommentAvatar({ user, avatar }: { user: string; avatar: string }) {
  const initial = user.replace(/^@/, "").charAt(0).toUpperCase() || "?";
  return (
    <FallbackImg
      src={avatar}
      alt={user}
      className="mt-[2px] h-7 w-7 shrink-0 rounded-full bg-white/10 object-cover"
      fallback={(
        <div
          className="mt-[2px] flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[color:var(--color-media-card)] text-[11px] font-bold text-white/70"
          aria-hidden
        >
          {initial}
        </div>
      )}
    />
  );
}

function Sparkles({ trigger, color }: { trigger: number; color: string }) {
  const [sparks, setSparks] = useState<{ id: number; angle: number }[]>([]);

  useEffect(() => {
    if (trigger > 0) {
      setSparks(
        Array.from({ length: 6 }, (_, i) => ({
          id: Date.now() + i,
          angle: (i / 6) * 360,
        })),
      );
    }
  }, [trigger]);

  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      {sparks.map((s) => (
        <motion.div
          key={s.id}
          initial={{ scale: 0, x: 0, y: 0, opacity: 1 }}
          animate={{
            scale: [0, 1.2, 0],
            x: Math.cos(s.angle * (Math.PI / 180)) * 22,
            y: Math.sin(s.angle * (Math.PI / 180)) * 22,
            opacity: [1, 1, 0],
          }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className="absolute h-[3px] w-[3px] rounded-full"
          style={{ backgroundColor: color }}
        />
      ))}
    </div>
  );
}

export function ReactionButton({
  icon: Icon,
  type,
  count,
}: {
  icon: LucideIcon;
  type: "up" | "down";
  count?: number;
}) {
  const [active, setActive] = useState(false);
  const [trigger, setTrigger] = useState(0);
  const activeColor = type === "up" ? "var(--accent)" : "#f87171";

  const handleTap = () => {
    const nextActive = !active;
    setActive(nextActive);
    if (nextActive) setTrigger((t) => t + 1);
  };

  const displayCount =
    count !== undefined ? (active && type === "up" ? count + 1 : count) : undefined;

  return (
    <button
      type="button"
      onClick={handleTap}
      className="group/btn relative -ml-2 flex cursor-pointer items-center gap-1.5 rounded-full border-none bg-transparent px-2 py-1 text-white/80 outline-none transition-colors hover:bg-white/10"
    >
      <motion.div
        whileTap={{ scale: 0.85 }}
        animate={
          active
            ? { scale: [1, 1.15, 1], rotate: [0, -8, 8, -4, 0] }
            : { scale: 1, rotate: 0 }
        }
        transition={{ duration: 0.3, ease: "easeOut" }}
        key={active ? "active" : "inactive"}
      >
        <Icon
          size={15}
          strokeWidth={active ? 2 : 1.5}
          color={active ? activeColor : "currentColor"}
          fill={active ? activeColor : "none"}
        />
      </motion.div>
      <Sparkles trigger={trigger} color={activeColor} />
      {displayCount !== undefined && displayCount > 0 && (
        <span className={`text-[12px] font-medium ${active ? "text-white" : "text-white/60"}`}>
          {formatCommentLikes(displayCount)}
        </span>
      )}
    </button>
  );
}
