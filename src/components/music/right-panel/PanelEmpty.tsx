import { useRuforgeStore } from "@/store/ruforgeStore";

/** Empty Queue or Recent: one line of what's missing and a way to go find music. */
export function PanelEmpty({ title, line }: { title: string; line: string }) {
  const setMusicView = useRuforgeStore((s) => s.setMusicView);
  return (
    <div className="flex flex-col items-center justify-center min-h-[360px] px-6 py-12 gap-6 text-center select-none">
      <div className="rf-music-panel-empty-art w-20 h-20 rounded-full flex items-center justify-center text-3xl bg-white/[0.05]">
        🦉
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-[15px] font-bold text-white/90">{title}</p>
        <p className="text-[13px] rf-panel-label">{line}</p>
      </div>
      <button
        type="button"
        onClick={() => setMusicView("explore")}
        className="px-6 py-2.5 rounded-full text-xs font-bold text-white bg-[color:var(--music-accent)] transition-[scale,filter] duration-200 hover:brightness-110 active:scale-95"
      >
        Go to Explore
      </button>
    </div>
  );
}
