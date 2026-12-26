import { Loader2, Pause, Play } from "@/components/icons/blade/icons";

export function PreviewGlyph({ state, size }: { state: "loading" | "pause" | "play"; size: number }) {
  if (state === "loading") return <Loader2 size={size} className="animate-spin" />;
  if (state === "pause") return <Pause size={size} />;
  return <Play size={size} className="translate-x-px" />;
}
