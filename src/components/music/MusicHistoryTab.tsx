import { memo, useEffect, useMemo, useState } from "react";

import type { MediaFile } from "@/types";
import type { PlayHistoryEntry } from "./musicPlayHistory";
import { musicTrackIdentityKey } from "./musicShelfDedup";
import { MusicRowContextMenu, type MusicRowContextMenuState } from "./MusicRowContextMenu";
import { musicTrackDragProps } from "./musicDragImage";
import { primaryArtist } from "./musicArtist";
import { PageSwap } from "@/components/motion/PageSwap";
import { PanelTrackRow } from "./right-panel/PanelTrackRow";
import { PanelEmpty } from "./right-panel/PanelEmpty";
import { PanelSectionLabel } from "./right-panel/PanelSectionLabel";
import { useEntryFileIndex } from "./right-panel/useEntryFileIndex";
import { groupByDay, playedAtLabel } from "./right-panel/history/historyGroups";
import "./right-panel/rightPanel.css";

type HistoryOrder = "recent" | "most-played";

const ORDERS: { id: HistoryOrder; label: string }[] = [
  { id: "recent", label: "Latest" },
  { id: "most-played", label: "Most played" },
];

type Props = {
  playingFile: MediaFile | null;
  entries: PlayHistoryEntry[];
  onPlay: (file: MediaFile) => void;
};

type RowExtras = { restLabel?: string; lead?: React.ReactNode };

const entryTitle = (entry: PlayHistoryEntry, file: MediaFile | undefined) =>
  entry.title || file?.name || (entry.path.split("/").pop() ?? "");

/** Re-renders once a minute so "12 min ago" does not go stale while the panel sits open. */
function useMinuteClock(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

export const MusicHistoryTab = memo(function MusicHistoryTab({ playingFile, entries, onPlay }: Props) {
  const [order, setOrder] = useState<HistoryOrder>("recent");
  const [menu, setMenu] = useState<MusicRowContextMenuState | null>(null);
  const fileByPath = useEntryFileIndex();
  const now = useMinuteClock();

  const days = useMemo(() => groupByDay(entries, now), [entries, now]);
  const ranked = useMemo(
    () => [...entries].sort((a, b) => b.playCount - a.playCount || b.playedAt - a.playedAt),
    [entries],
  );

  const playingIdentity = playingFile ? musicTrackIdentityKey(playingFile, primaryArtist) : null;
  const menuPath = menu?.context.kind === "song" ? menu.context.file.path : null;

  if (entries.length === 0) {
    return <PanelEmpty title="Nothing played yet" line="Your listening history shows up here" />;
  }

  const row = (entry: PlayHistoryEntry, extras: RowExtras) => {
    const file = fileByPath.get(entry.path);
    return (
      <PanelTrackRow
        key={entry.identityKey}
        file={file ?? null}
        title={entryTitle(entry, file)}
        artist={entry.artist || "Unknown artist"}
        active={entry.identityKey === playingIdentity}
        menuOpen={!!file && menuPath === file.path}
        rowProps={musicTrackDragProps(file)}
        onPlay={() => file && onPlay(file)}
        onMenu={(x, y) => file && setMenu({ context: { kind: "song", file }, x, y })}
        {...extras}
      />
    );
  };

  return (
    <>
      <div className="flex flex-col h-full overflow-hidden">
        <div className="shrink-0 flex items-center gap-4 px-4 pt-4 pb-1.5" role="tablist" aria-label="Order">
          {ORDERS.map((o) => (
            <button
              key={o.id}
              type="button"
              role="tab"
              aria-selected={order === o.id}
              data-active={order === o.id ? "true" : "false"}
              onClick={() => setOrder(o.id)}
              className="rf-panel-switch text-[13px] font-bold border-0 bg-transparent p-0"
            >
              {o.label}
            </button>
          ))}
        </div>

        <PageSwap
          swapKey={order}
          direction={order === "recent" ? "back" : "forward"}
          className="flex-1 min-h-0 overflow-y-auto rf-scrollbar flex flex-col pb-3"
        >
          {order === "recent"
            ? days.map((day) => (
                <section key={day.label} className="flex flex-col">
                  <PanelSectionLabel>{day.label}</PanelSectionLabel>
                  {day.entries.map((entry) => row(entry, { restLabel: playedAtLabel(entry.playedAt, now) }))}
                </section>
              ))
            : ranked.map((entry, i) =>
                row(entry, {
                  restLabel: entry.playCount === 1 ? "1 play" : `${entry.playCount} plays`,
                  lead: (
                    <span className="rf-history-rank" data-podium={i < 3 ? "true" : undefined}>
                      {i + 1}
                    </span>
                  ),
                }),
              )}
        </PageSwap>
      </div>

      <MusicRowContextMenu menu={menu} onClose={() => setMenu(null)} />
    </>
  );
});
