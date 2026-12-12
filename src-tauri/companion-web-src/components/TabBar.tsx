import { useRef, type CSSProperties } from "react";
import { Home, Library, RfIcon, Search, type IconifyName } from "./icons";
import type { Tab } from "../types";
import "./tabbar.css";

const TABS: readonly { id: Tab; label: string; Icon: typeof Home; filled?: IconifyName }[] = [
  { id: "home", label: "Home", Icon: Home, filled: "homeFilled" },
  { id: "search", label: "Search", Icon: Search },
  { id: "library", label: "Library", Icon: Library },
];

/**
 * Floating icon pill while nothing is loaded; the dock's data-docked turns it into a full-width bar with labels (tabbar.css).
 * Drag a finger across the bar to slide between tabs.
 */
export function TabBar({ tab, onTab }: { tab: Tab; onTab: (t: Tab) => void }) {
  const dragging = useRef(false);
  const last = useRef<Tab>(tab);
  last.current = tab;
  const index = Math.max(0, TABS.findIndex((t) => t.id === tab));

  const tabAt = (x: number, y: number): Tab | null => {
    const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-tab]");
    return (hit?.dataset.tab as Tab | undefined) ?? null;
  };

  return (
    <nav
      className="ph-tabbar"
      aria-label="Sections"
      style={{ "--tab-i": index } as CSSProperties}
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragging.current) return;
        const next = tabAt(e.clientX, e.clientY);
        if (next && next !== last.current) {
          last.current = next;
          onTab(next);
        }
      }}
      onPointerUp={(e) => {
        dragging.current = false;
        // Pointer capture retargets the click to the nav, so a plain tap is resolved here instead of by the button.
        const hit = tabAt(e.clientX, e.clientY);
        if (hit && hit !== last.current) onTab(hit);
      }}
      onPointerCancel={() => { dragging.current = false; }}
    >
      <span className="ph-tabbar-slide" aria-hidden />
      {TABS.map(({ id, label, Icon, filled }) => {
        const active = tab === id;
        return (
          <button
            key={id}
            type="button"
            data-tab={id}
            className={`ph-tabbar-btn${active ? " ph-tabbar-btn--on" : ""}`}
            onClick={() => onTab(id)}
            aria-current={active ? "page" : undefined}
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
