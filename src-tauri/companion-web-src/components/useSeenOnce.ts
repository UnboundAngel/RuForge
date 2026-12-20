import { useEffect, useRef } from "react";

/** True when this render is for a value the component already showed, so its entrance animation can be skipped. */
export function useSeenOnce(value: string | null): boolean {
  const last = useRef<string | null>(null);
  const seen = last.current === value;
  useEffect(() => {
    last.current = value;
  }, [value]);
  return seen;
}

/** An `initial` prop that skips the entrance for a value already shown. */
export const initialUnlessSeen = <T,>(seen: boolean, entrance: T): T | false => (seen ? false : entrance);
