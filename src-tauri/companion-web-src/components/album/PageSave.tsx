import { useSaveAll } from "../SaveAllButton";
import { Check, CircleArrowDown } from "../icons";
import type { CompanionItem } from "../../types";

const R = 13;
const C = 2 * Math.PI * R;

/** The ring fills with the whole page's share on the phone, so a long album shows real progress. */
function SavingRing({ fraction }: { fraction: number }) {
  return (
    <svg width={30} height={30} viewBox="0 0 30 30" aria-hidden>
      <circle cx="15" cy="15" r={R} fill="none" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2.5" />
      <circle
        className="ph-psave-ring"
        cx="15"
        cy="15"
        r={R}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={C}
        strokeDashoffset={C * (1 - Math.max(0.06, fraction))}
      />
      <rect x="11" y="11" width="8" height="8" rx="1.5" fill="currentColor" />
    </svg>
  );
}

/** Page-wide save: not saved, saving (tap stops), saved. */
export function PageSave({ items, label }: { items: CompanionItem[]; label: string }) {
  const s = useSaveAll(items, label);
  const state = s.running > 0 ? "saving" : s.allSaved ? "saved" : s.armed ? "armed" : "idle";
  return (
    <button type="button" className={`ph-dicon ph-psave ph-psave--${state}`} disabled={s.disabled} onClick={s.act} aria-label={s.ariaLabel}>
      {state === "saving" ? (
        <SavingRing fraction={s.fraction} />
      ) : state === "saved" ? (
        <span className="ph-psave-done"><Check size={17} strokeWidth={3} /></span>
      ) : (
        <CircleArrowDown size={30} strokeWidth={1.6} />
      )}
      {state === "armed" ? <span className="ph-psave-ask">Save {s.open}?</span> : null}
    </button>
  );
}
