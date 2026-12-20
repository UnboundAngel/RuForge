import { X } from "lucide-react";
import releaseLogo from "@/assets/brand/ruforge-logo.svg";

type Props = {
  version: string;
  onRestore?: () => void;
  onDismiss?: () => void;
};

/** The pill's face: logo, label, version, hairline and X. The real pill and the copy inside the dialog share it. */
export function WhatsNewPillRow({ version, onRestore, onDismiss }: Props) {
  return (
    <div className="flex items-center">
      <button
        type="button"
        onClick={onRestore}
        className="flex items-center gap-2 rounded-full py-1 pl-1.5 pr-2 text-[12px] font-semibold text-stone-100 transition-[background-color,transform] hover:bg-white/[0.06] active:scale-[0.98]"
      >
        <img src={releaseLogo} alt="" draggable={false} className="size-5 select-none rounded-[6px]" />
        What's new
        {version ? <span className="font-medium text-stone-500">{version}</span> : null}
      </button>
      <span className="mx-1 h-4 w-px bg-stone-500/20" aria-hidden />
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss What's new"
        className="grid size-6 place-items-center rounded-full text-stone-500 transition-colors hover:bg-white/[0.08] hover:text-stone-100"
      >
        <X size={13} strokeWidth={2.5} aria-hidden />
      </button>
    </div>
  );
}

/** Same row at rest inside the dialog, sized by the shell to the pill's rect. */
export function WhatsNewFoldFace({ version }: { version: string }) {
  return (
    <div className="flex size-full items-center rounded-full p-1">
      <WhatsNewPillRow version={version} />
    </div>
  );
}
