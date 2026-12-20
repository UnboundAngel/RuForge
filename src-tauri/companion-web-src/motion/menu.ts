import { useReduced } from "./reduced";
import { DUR } from "./tokens";

// Menu items arrive with a small spring and no visible overshoot on opacity.
const ITEM_SPRING = { type: "spring", bounce: 0.08, visualDuration: DUR.menuOpen - 0.06 } as const;
const ITEM_HIDDEN_Y = 10;

type Dir = 1 | -1;

/**
 * Variants for a menu list and its items: open springs items in one after another from the
 * end nearest the trigger, close fades them out faster in the opposite order. `from` 1 means
 * the trigger sits below the menu, so the bottom item leads.
 */
export function useStaggerMenu(from: Dir = 1) {
  const reduce = useReduced();
  const gap = reduce ? 0 : DUR.menuItemGap;
  const list = {
    open: { transition: { staggerChildren: gap, staggerDirection: -from as Dir } },
    closed: { transition: { staggerChildren: gap / 2, staggerDirection: from } },
  };
  const item = {
    open: { opacity: 1, y: 0, scale: 1, transition: reduce ? { duration: DUR.fadeIn } : { ...ITEM_SPRING, opacity: { duration: DUR.fadeIn } } },
    closed: {
      opacity: 0,
      y: reduce ? 0 : ITEM_HIDDEN_Y * from,
      scale: reduce ? 1 : 0.96,
      transition: { duration: reduce ? DUR.fadeOut : DUR.menuClose / 2 },
    },
  };
  return { list, item, initial: "closed", animate: "open", exit: "closed" } as const;
}
