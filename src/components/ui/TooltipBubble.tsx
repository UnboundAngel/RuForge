import { type CSSProperties, type Ref } from "react";

import { cn } from "@/lib/utils";
import "./tooltipCaret.css";

/** `dir` is where the diamond points (toward the anchor); `at` is its offset along that edge. */
export type TooltipCaret = { dir: "up" | "down" | "left" | "right"; at: number };

export type TooltipContent = {
  text: string;
  shortcut: string | null;
  wrap: boolean;
  caret: TooltipCaret | null;
};

type Props = TooltipContent & {
  bubbleRef?: Ref<HTMLSpanElement>;
  style?: CSSProperties;
};

export function TooltipBubble({ text, shortcut, wrap, caret, bubbleRef, style }: Props) {
  const merged = {
    ...style,
    ...(caret ? { "--rf-tip-caret-at": `${caret.at}px` } : null),
  } as CSSProperties;
  return (
    <span
      ref={bubbleRef}
      className={cn(
        "rf-music-tooltip",
        wrap && "rf-music-tooltip--wrap",
        caret && `rf-music-tooltip--caret-${caret.dir}`,
      )}
      style={merged}
      role="tooltip"
    >
      <span className="rf-music-tooltip-label">{text}</span>
      {shortcut && <kbd className="rf-music-tooltip-kbd">{shortcut}</kbd>}
    </span>
  );
}
