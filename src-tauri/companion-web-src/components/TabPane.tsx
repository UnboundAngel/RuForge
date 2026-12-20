import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { m, type MotionValue } from "motion/react";
import { DUR, useReduced, usePagerX } from "../motion";
import { TAB_ORDER, type Tab } from "../types";
import { holdArt } from "./LazyThumb";
import { TabSkeleton } from "./TabSkeleton";
import "./tabpane.css";

type Props = {
  id: Tab;
  current: Tab;
  /** While `paging`, a swipe, bar drag or tab change is moving the pages. */
  pager: { page: MotionValue<number>; paging: boolean };
  scrollRefs: MutableRefObject<Record<Tab, HTMLDivElement | null>>;
  children: ReactNode;
};

/**
 * One root tab. Whether it shows is read off the pager's page value, never a separate fade, so
 * a pane can't be left hidden by an interrupted animation. A tab that has never been opened
 * shows a skeleton while it slides past and only builds its rows once the pages settle on it.
 */
export function TabPane({ id, current, pager, scrollRefs, children }: Props) {
  const slot = TAB_ORDER.indexOf(id);
  const x = usePagerX(pager.page, slot);
  const here = id === current && !pager.paging;
  const [opened, setOpened] = useState(here);
  const el = useRef<HTMLDivElement | null>(null);
  const reduce = useReduced();

  useEffect(() => {
    if (here) setOpened(true);
  }, [here]);

  // New art waits for the pages to stop, so decoding never lands mid-drag.
  useEffect(() => holdArt(pager.paging), [pager.paging]);

  // Under reduced motion the pages jump, so the tab that lands crossfades in instead.
  const isCurrent = id === current;
  useLayoutEffect(() => {
    if (reduce && isCurrent) el.current?.animate([{ opacity: 0 }, { opacity: 1 }], DUR.fadeIn * 1000);
  }, [reduce, isCurrent]);

  return (
    <m.div
      ref={(node: HTMLDivElement | null) => {
        el.current = node;
        scrollRefs.current[id] = node;
      }}
      className="ph-scroll ph-tabpane"
      aria-hidden={!isCurrent}
      inert={!isCurrent}
      style={{ x }}
    >
      {opened ? children : <TabSkeleton />}
    </m.div>
  );
}
