import { useEffect, useRef, useState, type RefObject } from "react";

/** Live height of an element whose ref mounts once `remountKey` changes, so content can pad past it. */
export function useElementHeight<T extends HTMLElement>(remountKey: unknown): [RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [h, setH] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [remountKey]);
  return [ref, h];
}
