import { useCallback, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

type RippleDot = { id: number; x: number; y: number; r: number };

export function RippleBtn({
  className,
  style,
  children,
  onMouseDown,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const [ripples, setRipples] = useState<RippleDot[]>([]);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const r = Math.hypot(rect.width, rect.height);
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const id = performance.now() + Math.random();
      setRipples((prev) => [...prev, { id, x, y, r }]);
      setTimeout(() => setRipples((prev) => prev.filter((rp) => rp.id !== id)), 780);
      (onMouseDown as React.MouseEventHandler<HTMLButtonElement> | undefined)?.(e);
    },
    [onMouseDown],
  );

  return (
    <button
      className={cn("relative overflow-hidden", className)}
      style={style}
      onMouseDown={handleMouseDown}
      {...rest}
    >
      {/* Ripples render first so the content paints above them via relative z-10. */}
      {ripples.map((rp) => (
        <motion.span
          key={rp.id}
          aria-hidden
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: [0, 0.92, 1.18], opacity: [0.48, 0.34, 0] }}
          transition={{
            duration: 0.72,
            ease: [0.22, 1, 0.36, 1],
            times: [0, 0.32, 1],
          }}
          style={{
            position: "absolute",
            left: rp.x - rp.r,
            top: rp.y - rp.r,
            width: rp.r * 2,
            height: rp.r * 2,
            borderRadius: "50%",
            background: "rgba(255,255,255,0.32)",
            boxShadow: "0 0 0 1px rgba(255,255,255,0.06)",
            pointerEvents: "none",
            zIndex: 0,
            willChange: "transform, opacity",
          }}
        />
      ))}
      <span className="relative z-10 flex items-center gap-1.5">
        {children}
      </span>
    </button>
  );
}
