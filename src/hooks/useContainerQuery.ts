import { useLayoutEffect, type RefObject } from "react";

/** Tailwind's `@container` sizes in rem, so `cq("2xl")` matches what `@2xl:` did. */
const SIZES = { md: 28, lg: 32, "2xl": 42, "3xl": 48, "5xl": 64 } as const;
export type ContainerSize = keyof typeof SIZES;
type Query = (size: ContainerSize) => boolean;
const ASCENDING = Object.values(SIZES).sort((a, b) => a - b);

const reached = (widthPx: number, remPx: number) => Math.max(0, ...ASCENDING.filter((size) => widthPx / remPx >= size));

/**
 * `@container` breakpoints resolved in JS and written as CSS variables on the element, with no
 * React render. WebKitGTK re-resolves the style of a query container's whole subtree on every
 * frame its width changes, which cost ~20ms a frame while the Music right panel eased; a re-render
 * at each crossed breakpoint still cost a dropped frame. `varsFor` must be stable. Pass `active`
 * when the element mounts later than the component, so the observer attaches once it exists.
 */
export function useContainerVars(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
  varsFor: (cq: Query) => Record<string, string>,
) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const remPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const apply = (tier: number) => {
      for (const [name, value] of Object.entries(varsFor((size) => tier >= SIZES[size]))) {
        el.style.setProperty(name, value);
      }
    };
    const s = getComputedStyle(el);
    // Container queries read the content box: no padding, no scrollbar.
    let last = reached(el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight), remPx);
    apply(last);
    const ro = new ResizeObserver(([entry]) => {
      const next = reached(entry.contentRect.width, remPx);
      if (next === last) return;
      last = next;
      apply(next);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, active, varsFor]);
}
