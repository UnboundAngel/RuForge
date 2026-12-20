/** Shared player bar chrome: darker rest, slightly lighter hover. */
export const playerBarChromeClass =
  "bg-white/[0.06] transition-colors hover:bg-white/[0.11]";

/** Solo control (play): 36×36 circle. */
export const playerBarSoloBtnClass = `flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white active:scale-95 ${playerBarChromeClass}`;

/** Button inside a shared group pill. */
export const playerBarInnerBtnClass =
  "flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-transparent text-white transition-colors hover:bg-white/[0.11] active:scale-95";
