import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Undo2 } from "@/components/icons/blade/icons";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "../lib/utils";
import { useStuckHeader } from "../hooks/useStuckHeader";
import {
  listRecentlyDeleted,
  restoreRecentlyDeleted,
  removeRecentlyDeletedEntry,
  bumpRecentlyDeletedCount,
  setRecentlyDeletedCount,
  type RecentlyDeletedEntry,
} from "../lib/recentlyDeleted";
import { useRuforgeStore } from "../store/ruforgeStore";
import { systemTrashName } from "../platformPaths";
import {
  SettingsModalBtnPrimary,
  SettingsModalBtnSecondary,
  SettingsModalShell,
} from "./settings/SettingsModalShell";
import { GoneSection } from "./recentlyDeleted/GoneSection";
import { VaultCard, type BusyKind } from "./recentlyDeleted/VaultCard";

type Props = {
  open: boolean;
  onClose: () => void;
};

type VaultSort = "newest" | "oldest" | "name" | "size";

const SORTS: { key: VaultSort; label: string }[] = [
  { key: "newest", label: "Newest" },
  { key: "oldest", label: "Oldest" },
  { key: "name", label: "Name" },
  { key: "size", label: "Size" },
];

const TOOLBAR_H = 44;
const VAULT_GRID = "grid grid-cols-[repeat(auto-fill,minmax(188px,1fr))] gap-x-2 gap-y-3";

const deletedMs = (e: RecentlyDeletedEntry) => {
  const t = new Date(e.deletedAt).getTime();
  return Number.isNaN(t) ? 0 : t;
};

function sortEntries(list: RecentlyDeletedEntry[], sort: VaultSort): RecentlyDeletedEntry[] {
  const out = [...list];
  switch (sort) {
    case "newest":
      return out.sort((a, b) => deletedMs(b) - deletedMs(a));
    case "oldest":
      return out.sort((a, b) => deletedMs(a) - deletedMs(b));
    case "name":
      return out.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base", numeric: true }));
    case "size":
      return out.sort((a, b) => (b.sizeBytes ?? -1) - (a.sizeBytes ?? -1));
  }
}

type VaultGroup = { key: string; label: string | null; entries: RecentlyDeletedEntry[] };

/** Recoverable items follow the chosen sort; anything already gone from the trash goes to a collapsed section. */
function buildGroups(entries: RecentlyDeletedEntry[], sort: VaultSort): { groups: VaultGroup[]; gone: RecentlyDeletedEntry[] } {
  const sorted = sortEntries(entries, sort);
  const live = sorted.filter((e) => e.recoverable);
  const gone = sorted.filter((e) => !e.recoverable);
  const groups: VaultGroup[] = [];
  if (sort === "newest" || sort === "oldest") {
    const now = new Date();
    const byDay = new Map<string, RecentlyDeletedEntry[]>();
    for (const entry of live) {
      const label = dayLabel(entry.deletedAt, now);
      const list = byDay.get(label);
      if (list) list.push(entry);
      else byDay.set(label, [entry]);
    }
    for (const [label, list] of byDay) groups.push({ key: label, label, entries: list });
  } else if (live.length > 0) {
    groups.push({ key: "all", label: null, entries: live });
  }
  return { groups, gone };
}

export function RecentlyDeletedModal({ open, onClose }: Props) {
  const notify = useRuforgeStore((s) => s.notify);
  const fetchEntries = useRuforgeStore((s) => s.fetchEntries);
  const [entries, setEntries] = useState<RecentlyDeletedEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState<{ id: string; kind: BusyKind } | null>(null);
  const [sort, setSort] = useState<VaultSort>("newest");
  const [goneOpen, setGoneOpen] = useState(false);
  const loadGen = useRef(0);

  const refresh = useCallback(async () => {
    const gen = ++loadGen.current;
    setLoading(true);
    try {
      const list = await listRecentlyDeleted();
      if (gen !== loadGen.current) return;
      setEntries(list);
      setRecentlyDeletedCount(list.length);
      setSelectedId((prev) => {
        if (prev && list.some((e) => e.id === prev)) return prev;
        return list.find((e) => e.recoverable)?.id ?? list[0]?.id ?? null;
      });
    } catch (e) {
      console.error(e);
      if (gen === loadGen.current) notify("Could not load Recently Deleted.", "error");
    } finally {
      if (gen === loadGen.current) setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    if (open) void refresh();
    else {
      loadGen.current += 1;
      setSelectedId(null);
      setBusy(null);
      setLoading(false);
      setGoneOpen(false);
    }
  }, [open, refresh]);

  const { groups, gone } = useMemo(() => buildGroups(entries, sort), [entries, sort]);
  const ordered = useMemo(
    () => [...groups.flatMap((g) => g.entries), ...(goneOpen ? gone : [])],
    [groups, gone, goneOpen],
  );

  const toggleGone = () => {
    if (goneOpen && selectedId && gone.some((e) => e.id === selectedId)) {
      setSelectedId(groups[0]?.entries[0]?.id ?? null);
    }
    setGoneOpen((v) => !v);
  };

  const forgetAllGone = async () => {
    if (busy !== null || gone.length === 0) return;
    setBusy({ id: "gone", kind: "forget" });
    const ids = new Set(gone.map((e) => e.id));
    try {
      for (const id of ids) await removeRecentlyDeletedEntry(id);
      setEntries((prev) => prev.filter((e) => !ids.has(e.id)));
      bumpRecentlyDeletedCount(-ids.size);
      if (selectedId && ids.has(selectedId)) setSelectedId(groups[0]?.entries[0]?.id ?? null);
      setGoneOpen(false);
    } catch (e) {
      console.error(e);
      notify("Could not remove entries.", "error");
      await refresh();
    } finally {
      setBusy(null);
    }
  };
  const selected = entries.find((e) => e.id === selectedId) ?? null;
  const recoverableCount = entries.filter((e) => e.recoverable).length;
  const isBusy = busy !== null;

  const removeFromList = (removedId: string) => {
    const idx = ordered.findIndex((e) => e.id === removedId);
    const rest = ordered.filter((e) => e.id !== removedId);
    setSelectedId((rest[idx] ?? rest[idx - 1] ?? rest[0])?.id ?? null);
    setEntries((prev) => prev.filter((e) => e.id !== removedId));
    bumpRecentlyDeletedCount(-1);
  };

  const handleRestore = async (entry: RecentlyDeletedEntry) => {
    if (!entry.recoverable || isBusy) return;
    setBusy({ id: entry.id, kind: "restore" });
    try {
      const result = await restoreRecentlyDeleted(entry.id);
      if (result.restored) {
        await new Promise((r) => setTimeout(r, 380));
        removeFromList(entry.id);
        notify("Restored to your library.");
        void useRuforgeStore.getState().refreshStorageStats();
        void fetchEntries({ manageLoadingStart: false, skipPosterBackfill: true, skipScrubBackfill: true });
      } else if (!result.recoverable) {
        notify(`Files are no longer in the system ${systemTrashName()}.`, "warning");
        await refresh();
      } else {
        notify("Restore could not complete.", "error");
      }
    } catch (e) {
      console.error(e);
      notify("Restore failed.", "error");
    } finally {
      setBusy(null);
    }
  };

  const restoreRef = useRef(handleRestore);
  restoreRef.current = handleRestore;
  // Stable identity keeps memoized cards from re-rendering, and re-measuring their layout, on every modal render.
  const onCardRestore = useCallback((entry: RecentlyDeletedEntry) => void restoreRef.current(entry), []);

  const handleDismiss = async (entry: RecentlyDeletedEntry) => {
    if (isBusy) return;
    setBusy({ id: entry.id, kind: "forget" });
    try {
      await removeRecentlyDeletedEntry(entry.id);
      removeFromList(entry.id);
    } catch (e) {
      console.error(e);
      notify("Could not remove entry.", "error");
    } finally {
      setBusy(null);
    }
  };

  const footer =
    entries.length > 0 ? (
      <>
        {selected ? (
          <SettingsModalBtnSecondary disabled={isBusy} onClick={() => void handleDismiss(selected)}>
            {busy?.id === selected.id && busy.kind === "forget" ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 size={13} className="animate-spin" />
                Forgetting…
              </span>
            ) : (
              "Forget"
            )}
          </SettingsModalBtnSecondary>
        ) : null}
        {selected?.recoverable ? (
          <SettingsModalBtnPrimary disabled={isBusy} onClick={() => void handleRestore(selected)} className="gap-2">
            {busy?.id === selected.id && busy.kind === "restore" ? (
              <>
                <Loader2 size={13} className="animate-spin" />
                Restoring…
              </>
            ) : (
              <>
                <Undo2 size={13} aria-hidden />
                Restore
              </>
            )}
          </SettingsModalBtnPrimary>
        ) : null}
      </>
    ) : undefined;

  return (
    <SettingsModalShell
      open={open}
      onClose={onClose}
      titleId="recently-deleted-title"
      eyebrow={null}
      title="Recently deleted"
      description={`Restore an item to your library while its files are still in the ${systemTrashName()}.`}
      zIndexClass="z-[120]"
      maxWidthClass="max-w-[min(90vw,60rem)]"
      maxHeightClass="max-h-[min(88vh,48rem)]"
      bodyScrollInsetTop={entries.length > 0 ? TOOLBAR_H : undefined}
      bodyClassName="pt-0 pb-3"
      footerClassName="pb-4 pt-3"
      disableDismiss={isBusy}
      footer={footer}
    >
      {loading && entries.length === 0 ? (
        <div className="flex min-h-[12rem] items-center justify-center text-stone-500">
          <Loader2 size={20} className="animate-spin text-[color:var(--accent)]" aria-label="Loading" />
        </div>
      ) : entries.length === 0 ? (
        <p className="py-14 text-center text-[13px] text-stone-500">
          nothing here. deleted videos show up until you restore or forget them.
        </p>
      ) : (
        <>
          <VaultToolbar
            total={entries.length}
            recoverable={recoverableCount}
            sort={sort}
            onSort={setSort}
          />
          <div role="listbox" aria-label="Deleted items" className="flex flex-col gap-5 pt-3">
            {groups.map((group) => (
              <section key={group.key} className="flex flex-col gap-2">
                {group.label ? (
                  <h3 className="px-1.5 text-[12px] font-semibold text-stone-400">{group.label}</h3>
                ) : null}
                <div className={VAULT_GRID}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    {group.entries.map((entry, index) => (
                      <VaultCard
                        key={entry.id}
                        index={index}
                        entry={entry}
                        selected={entry.id === selectedId}
                        busyKind={busy?.id === entry.id ? busy.kind : null}
                        locked={isBusy && busy?.id !== entry.id}
                        onSelect={setSelectedId}
                        onRestore={onCardRestore}
                      />
                    ))}
                  </AnimatePresence>
                </div>
              </section>
            ))}
            {gone.length > 0 ? (
              <GoneSection
                entries={gone}
                open={goneOpen}
                onToggle={toggleGone}
                onForgetAll={() => void forgetAllGone()}
                forgettingAll={busy?.id === "gone"}
                locked={isBusy}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onRestore={onCardRestore}
              />
            ) : null}
          </div>
        </>
      )}
    </SettingsModalShell>
  );
}

function VaultToolbar({
  total,
  recoverable,
  sort,
  onSort,
}: {
  total: number;
  recoverable: number;
  sort: VaultSort;
  onSort: (sort: VaultSort) => void;
}) {
  const { sentinelRef, stuck } = useStuckHeader();
  return (
    <>
      <div ref={sentinelRef} aria-hidden className="h-px -mb-px" />
      <div className="sticky top-0 z-10 -mx-6 bg-[color:var(--rf-surface-deep)] px-6">
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-0 bg-[color:var(--rf-surface)] transition-opacity duration-200 motion-reduce:transition-none",
            stuck ? "opacity-100" : "opacity-0",
          )}
        />
        <div className="relative flex items-center justify-between gap-3 px-1.5" style={{ height: TOOLBAR_H }}>
          <p className="truncate text-[12px] tabular-nums text-stone-500">
            <span className="font-semibold text-stone-200">{total}</span> {total === 1 ? "item" : "items"}
            {recoverable < total ? (
              <>
                {" · "}
                <span className="font-semibold text-stone-200">{recoverable}</span> recoverable
              </>
            ) : null}
          </p>
          <div role="radiogroup" aria-label="Sort" className="flex shrink-0 items-center rounded-lg bg-[color:var(--rf-surface)] p-0.5">
            {SORTS.map((s) => {
              const active = s.key === sort;
              return (
                <button
                  key={s.key}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onSort(s.key)}
                  className={cn(
                    "relative rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors duration-150",
                    active ? "text-stone-100" : "text-stone-500 hover:text-stone-200",
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="rf-vault-sort"
                      aria-hidden
                      className="absolute inset-0 rounded-md bg-[color:var(--rf-field-hover)]"
                      transition={{ type: "spring", stiffness: 520, damping: 40 }}
                    />
                  ) : null}
                  <span className="relative">{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}

function dayLabel(iso: string, now: Date): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Earlier";
  const startOf = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(d)) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return "This week";
  return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}
