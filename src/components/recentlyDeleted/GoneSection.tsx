import { ChevronDown, Loader2 } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { systemTrashName } from "../../platformPaths";
import type { RecentlyDeletedEntry } from "../../lib/recentlyDeleted";
import { SettingsModalBtnSecondary } from "../settings/SettingsModalShell";
import { VaultCard } from "./VaultCard";
import { EASE } from "./vaultEase";

export function GoneSection({
  entries,
  open,
  onToggle,
  onForgetAll,
  forgettingAll,
  locked,
  selectedId,
  onSelect,
  onRestore,
}: {
  entries: RecentlyDeletedEntry[];
  open: boolean;
  onToggle: () => void;
  onForgetAll: () => void;
  forgettingAll: boolean;
  locked: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onRestore: (entry: RecentlyDeletedEntry) => void;
}) {
  return (
    <section className="flex flex-col">
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl bg-[color:var(--rf-field)] px-3 py-2.5 text-left transition-colors duration-150 hover:bg-[color:var(--rf-field-raised)]"
        >
          <motion.span
            aria-hidden
            animate={{ rotate: open ? 180 : 0 }}
            transition={{ duration: 0.25, ease: EASE }}
            className="flex shrink-0 text-stone-500"
          >
            <ChevronDown size={15} strokeWidth={2.5} />
          </motion.span>
          <span className="truncate text-[13px] font-medium text-stone-300">
            No longer in the {systemTrashName()}
          </span>
          <span className="shrink-0 text-[12px] tabular-nums text-stone-500">{entries.length}</span>
          <span className="ml-auto hidden shrink-0 text-[11px] text-stone-600 sm:inline">Can't be restored</span>
        </button>
        <SettingsModalBtnSecondary disabled={locked} onClick={onForgetAll}>
          {forgettingAll ? (
            <span className="inline-flex items-center gap-2">
              <Loader2 size={13} className="animate-spin" />
              Forgetting…
            </span>
          ) : (
            "Forget all"
          )}
        </SettingsModalBtnSecondary>
      </div>
      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            key="gone-grid"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: EASE }}
            className="overflow-hidden"
          >
            <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-2 gap-y-3 pt-3">
              <AnimatePresence mode="popLayout">
                {entries.map((entry, index) => (
                  <VaultCard
                    key={entry.id}
                    index={index}
                    entry={entry}
                    selected={entry.id === selectedId}
                    busyKind={null}
                    locked={locked}
                    onSelect={onSelect}
                    onRestore={onRestore}
                  />
                ))}
              </AnimatePresence>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  );
}
