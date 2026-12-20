import "./tabskeleton.css";

const ROWS = 8;

/** Stands in for a tab that has never been opened, so sliding past it fetches nothing from the PC. */
export function TabSkeleton() {
  return (
    <div className="ph-tabskel" aria-hidden>
      <span className="ph-skel ph-tabskel-title" />
      {Array.from({ length: ROWS }, (_, i) => (
        <div key={i} className="ph-tabskel-row">
          <span className="ph-skel ph-tabskel-art" />
          <span className="ph-tabskel-lines">
            <span className="ph-skel ph-tabskel-line" />
            <span className="ph-skel ph-tabskel-line ph-tabskel-line--short" />
          </span>
        </div>
      ))}
    </div>
  );
}
