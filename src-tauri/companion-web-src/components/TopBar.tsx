import type { ReactNode } from "react";
import { useScrollCompact } from "../useScrollCompact";
import "./topbar.css";

export type TopTab<T extends string> = { id: T; label: string };

type Props<T extends string> = {
  title: string;
  trailing?: ReactNode;
  tabs?: { value: T; options: TopTab<T>[]; onChange: (v: T) => void };
};

/** Round side buttons around a centered title, text tabs under it. Past the first scroll the title row tucks away and only the tabs stay pinned. */
export function TopBar<T extends string>({ title, trailing, tabs }: Props<T>) {
  const { ref, compact } = useScrollCompact<HTMLElement>();
  const tucked = compact && !!tabs;
  return (
    <header ref={ref} className={`ph-tb${tucked ? " ph-tb--tucked" : ""}`}>
      <div className="ph-tb-row" aria-hidden={tucked}>
        <span className="ph-tb-side">
          <img className="ph-tb-avatar" src="/apple-touch-icon.png" alt="" draggable={false} />
        </span>
        <h1 className="ph-tb-title">{title}</h1>
        <span className="ph-tb-side ph-tb-side--end">{trailing}</span>
      </div>
      {tabs ? (
        <div className="ph-tb-tabs" role="tablist">
          {tabs.options.map((t) => {
            const on = t.id === tabs.value;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={on}
                className={`ph-tb-tab${on ? " ph-tb-tab--on" : ""}`}
                onClick={() => tabs.onChange(t.id)}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      ) : null}
    </header>
  );
}

/** One round dark button. */
export function TopBarButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="ph-tb-btn" aria-label={label} onClick={onClick}>
      {children}
    </button>
  );
}
