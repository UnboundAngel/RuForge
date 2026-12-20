import type { ReactNode } from "react";
import { NavBar } from "../NavBar";
import { useLargeTitle } from "../useLargeTitle";
import "./panels.css";

type Props = { title: string; sub?: string; flush?: boolean; onBack: () => void; children: ReactNode };

/** A pushed page for one sidebar tile: big title, a quiet line under it, then its content. */
export function PanelPage({ title, sub, flush, onBack, children }: Props) {
  const { titleRef, under } = useLargeTitle<HTMLHeadingElement>();
  return (
    <div className="ph-libpage ph-panel">
      <NavBar title={title} solid={under} onBack={onBack} />
      <header className="ph-lsh ph-pad-x">
        <h1 className="ph-lsh-title" ref={titleRef}>{title}</h1>
        {sub ? <p className="ph-panel-sub">{sub}</p> : null}
      </header>
      <div className={flush ? "ph-panel-body" : "ph-panel-body ph-pad-x"}>{children}</div>
    </div>
  );
}
