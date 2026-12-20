import { openExternalUrl } from "@/lib/openExternal";
import { motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, Check, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { ResourceCardFace } from "../guides/ResourceCardFace";
import { RESOURCE_CARD_CLASS } from "../guides/resourceCardTokens";

export function SentBody({
  pr,
  gameName,
  resource,
  onAgain,
  onClose,
}: {
  pr: string;
  gameName: string;
  resource: React.ComponentProps<typeof ResourceCardFace>["resource"];
  onAgain: () => void;
  onClose: () => void;
}) {
  const reduce = useReducedMotion();
  return (
    <div className="flex flex-col items-center px-6 pt-8 pb-6 text-center">
      <motion.span
        initial={reduce ? { opacity: 0 } : { scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={reduce ? { duration: 0.15 } : { type: "spring", stiffness: 420, damping: 22 }}
        className="flex h-14 w-14 items-center justify-center rounded-full bg-[color:var(--accent)] text-[color:var(--rf-on-accent)]"
      >
        <Check size={26} strokeWidth={3} />
      </motion.span>
      <p className="mt-5 text-[17px] font-bold text-stone-50">Thanks, it's on its way</p>
      <p className="mt-1.5 max-w-sm text-[13px] font-medium leading-relaxed text-stone-500">
        Someone will check it soon. Once it's approved, it shows up in {gameName} guides for everyone.
      </p>
      <div className={cn(RESOURCE_CARD_CLASS, "mt-6 w-full max-w-[300px]")}>
        <ResourceCardFace resource={resource} />
      </div>
      <div className="mt-6 flex w-full max-w-[460px] items-center gap-2">
        <button
          type="button"
          onClick={onAgain}
          className="flex h-11 flex-1 items-center justify-center gap-2 rounded-[12px] bg-[color:var(--rf-field)] text-[13px] font-bold text-stone-100 transition-colors hover:bg-[color:var(--rf-field-hover)] active:scale-[0.98]"
        >
          <Plus size={15} strokeWidth={2.5} />
          Suggest another
        </button>
        <button
          type="button"
          onClick={onClose}
          className="flex h-11 flex-1 items-center justify-center rounded-[12px] bg-[color:var(--accent)] text-[13px] font-bold text-[color:var(--rf-on-accent)] transition-[filter,transform] hover:brightness-110 active:scale-[0.97]"
        >
          Done
        </button>
      </div>
      <button
        type="button"
        onClick={() => void openExternalUrl(pr)}
        className="mt-4 flex items-center gap-1 rounded-[8px] px-2 py-1 text-[12px] font-semibold text-stone-500 transition-colors hover:text-stone-200"
      >
        Follow the review on GitHub
        <ArrowUpRight size={13} strokeWidth={2.5} />
      </button>
    </div>
  );
}
