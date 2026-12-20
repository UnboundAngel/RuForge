import { useState, type PointerEvent } from "react";
import { m, useMotionValueEvent, useTransform } from "motion/react";
import { Home, Library, RfIcon, Search, type IconifyName } from "./icons";
import { TAB_ORDER, type Tab } from "../types";
import type { useTabPager } from "../motion";
import "./tabbar.css";

const TAB_LOOK: Record<Tab, { label: string; Icon: typeof Home; filled?: IconifyName }> = {
  home: { label: "Home", Icon: Home, filled: "homeFilled" },
  search: { label: "Search", Icon: Search },
  library: { label: "Library", Icon: Library },
};
const TABS = TAB_ORDER.map((id) => ({ id, ...TAB_LOOK[id] }));

type Pager = ReturnType<typeof useTabPager<Tab>>;

function tabAt(x: number, y: number): Tab | null {
  const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-tab]");
  return (hit?.dataset.tab as Tab | undefined) ?? null;
}

/** One tab's travel in px, read off the buttons so the docked bar's wider spread counts too. */
function slotWidth(nav: HTMLElement): number {
  const [a, b] = nav.querySelectorAll<HTMLElement>("[data-tab]");
  return a && b ? b.getBoundingClientRect().left - a.getBoundingClientRect().left : nav.offsetWidth / TABS.length;
}

/**
 * Floating icon pill while nothing is loaded; the dock's data-docked turns it into a full-width bar with labels (tabbar.css).
 * The pill rides the pager's page, so dragging along the bar carries it and the pages under the finger together.
 */
export function TabBar({ tab, onTab, pager }: { tab: Tab; onTab: (t: Tab) => void; pager: Pager }) {
  const pillX = useTransform(pager.page, (p) => `${p * 100}%`);
  const [lit, setLit] = useState(tab);
  const shown = pager.paging ? lit : tab;
  useMotionValueEvent(pager.page, "change", (p) => {
    const near = TABS[Math.min(TABS.length - 1, Math.max(0, Math.round(p)))].id;
    if (near !== lit) setLit(near);
  });

  return (
    <nav
      className="ph-tabbar"
      aria-label="Sections"
      onPointerDown={(e: PointerEvent<HTMLElement>) => pager.barDrag.down(e, slotWidth(e.currentTarget))}
      onPointerMove={pager.barDrag.move}
      onPointerUp={(e) => {
        if (pager.barDrag.up(e)) return;
        // Pointer capture retargets the click to the nav, so a plain tap is resolved here instead of by the button.
        const hit = tabAt(e.clientX, e.clientY);
        if (hit) onTab(hit);
      }}
      onPointerCancel={pager.barDrag.up}
    >
      <m.span className="ph-tabbar-slide" style={{ x: pillX }} aria-hidden />
      {TABS.map(({ id, label, Icon, filled }) => {
        const active = shown === id;
        return (
          <button
            key={id}
            type="button"
            data-tab={id}
            className={`ph-tabbar-btn${active ? " ph-tabbar-btn--on" : ""}`}
            onClick={(e) => {
              // Keyboard and screen reader activation only: a pointer tap ends in the nav's pointerup.
              if (e.detail === 0) onTab(id);
            }}
            aria-current={tab === id ? "page" : undefined}
            aria-label={label}
          >
            <span className="ph-tabbar-icon">
              {active && filled ? <RfIcon name={filled} size={26} /> : <Icon size={24} strokeWidth={active ? 2.4 : 2} />}
            </span>
            <span className="ph-tabbar-label" aria-hidden>{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
