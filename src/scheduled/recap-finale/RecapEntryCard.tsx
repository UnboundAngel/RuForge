import { useEffect, useState } from "react";
import { Play } from "@/components/icons/blade/icons";
import { FadePresence } from "@/components/motion/PageSwap";
import { PrimaryButton } from "@/components/system-center/SystemCenterParts";
import { entriesExpired, openRecap, RECAP_YEAR } from "./note";
import { loadRecap, readyRecap } from "./recapLoader";

export function RecapEntryCard() {
  const [recap, setRecap] = useState(readyRecap);

  useEffect(() => {
    let live = true;
    if (!entriesExpired()) loadRecap().then((next) => live && setRecap(next), console.error);
    return () => {
      live = false;
    };
  }, []);

  return (
    <FadePresence show={recap !== null && !recap.sample}>
      <section className="flex items-center justify-between gap-6 rounded-[22px] bg-[color:var(--rf-field)] px-6 py-7">
        <p className="font-display text-[28px] font-bold leading-tight tracking-tight text-stone-50">
          Your {RECAP_YEAR} in RuForge
        </p>
        <PrimaryButton onClick={openRecap}>
          <Play size={14} aria-hidden />
          Play
        </PrimaryButton>
      </section>
    </FadePresence>
  );
}
