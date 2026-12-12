import type { ReactNode } from "react";
import "./pagehead.css";

type Props = { title: string; trailing?: ReactNode; children?: ReactNode };

/** Spotify's tab header: the title row scrolls away while whatever is passed as children stays pinned under it. */
export function PageHeader({ title, trailing, children }: Props) {
  return (
    <header className="ph-sh">
      <div className="ph-sh-row ph-pad-x">
        <img className="ph-sh-avatar" src="/apple-touch-icon.png" alt="" draggable={false} />
        <h1 className="ph-sh-title">{title}</h1>
        {trailing ? <span className="ph-sh-actions">{trailing}</span> : null}
      </div>
      {children}
    </header>
  );
}

export function HeaderButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="ph-sh-btn" aria-label={label} onClick={onClick}>
      {children}
    </button>
  );
}
