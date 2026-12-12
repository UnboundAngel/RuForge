import { cn } from "@/lib/utils";

/** Fades a row button out in place so the controls beside it do not jump. */
export function hideInPlace(show: boolean) {
  return {
    tabIndex: show ? 0 : -1,
    "aria-hidden": !show,
    className: cn("transition-opacity duration-200", !show && "pointer-events-none opacity-0"),
  };
}
