import { ChevronLeft } from "@/components/icons/blade/icons";

type Props = {
  onClick: () => void;
  label?: string;
  /** `overlay` sits on art or footage in white; `inherit` takes the surrounding text color and dims it instead. */
  tone?: "overlay" | "inherit";
  /** Solid black backing for busy footage where a bare label can get lost. */
  pill?: boolean;
  /** Placement and extras only; the look comes from here so every Back reads the same. */
  className?: string;
};

const PILL = "rounded-full bg-black py-1.5 pl-2 pr-3.5";

const TONES = {
  overlay: "text-white/75 hover:text-white focus-visible:text-white",
  inherit: "opacity-70 hover:opacity-100 focus-visible:opacity-100",
};

export function BackButton({ onClick, label = "Back", tone = "overlay", pill, className = "" }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1 text-sm font-semibold transition-[color,opacity] duration-200 focus-visible:outline-none ${TONES[tone]} ${pill ? PILL : ""} ${className}`}
    >
      <ChevronLeft
        size={18}
        className="-ml-0.5 shrink-0"
        aria-hidden
      />
      {label}
    </button>
  );
}
