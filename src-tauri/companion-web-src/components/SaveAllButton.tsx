import { useEffect, useState } from "react";
import { cancelSave, saveMany, useOfflineState } from "../offlineStore";
import { Check, Download, X } from "./icons";
import type { CompanionItem } from "../types";
import "./save.css";

/** Saving this many at once asks for a second tap; Stop is always one tap. */
const CONFIRM_ABOVE = 25;
const CONFIRM_MS = 4000;

/** Batch save state for a page or list: save the rest, or stop whatever of it is still downloading. */
export function useSaveAll(items: CompanionItem[], label: string) {
  const { saved, progress, queued } = useOfflineState();
  const open = items.filter((i) => !saved.has(i.id));
  const running = items.filter((i) => progress.has(i.id) || queued.has(i.id));
  const allSaved = items.length > 0 && open.length === 0;

  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), CONFIRM_MS);
    return () => window.clearTimeout(t);
  }, [armed]);

  const act = () => {
    if (running.length > 0) {
      running.forEach((i) => cancelSave(i.id));
    } else if (open.length > CONFIRM_ABOVE && !armed) {
      setArmed(true);
    } else {
      setArmed(false);
      saveMany(open, label);
    }
  };

  const aria = running.length > 0 ? `Stop downloading ${label}` : allSaved ? `${label} is saved` : `Save ${label} to this device`;
  const partial = running.reduce((n, i) => n + (progress.get(i.id) ?? 0), 0);
  return {
    open: open.length,
    running: running.length,
    allSaved,
    armed,
    act,
    ariaLabel: armed ? `Tap again to save ${open.length} items from ${label}` : aria,
    disabled: items.length === 0 || (allSaved && running.length === 0),
    /** Share of the list on the phone, counting the part of each running download. */
    fraction: items.length > 0 ? (items.length - open.length + partial) / items.length : 0,
  };
}

type Props = { items: CompanionItem[]; label: string; className: string };

export function SaveAllButton({ items, label, className }: Props) {
  const s = useSaveAll(items, label);
  const text = s.running > 0 ? `Stop ${s.running}` : s.allSaved ? "Saved" : s.armed ? `Save ${s.open}? Tap again` : `Save ${s.open}`;
  const Icon = s.running > 0 ? X : s.allSaved ? Check : Download;

  return (
    <button
      type="button"
      className={`${className}${s.allSaved ? " ph-save-all--done" : ""}${s.armed ? " ph-save-all--armed" : ""}`}
      disabled={s.disabled}
      onClick={s.act}
      aria-label={s.ariaLabel}
    >
      <Icon size={16} strokeWidth={2.25} />
      {text}
    </button>
  );
}
