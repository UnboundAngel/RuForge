import { memo, useMemo, useState, useCallback, useRef, useEffect } from "react";
import { Reorder, useReducedMotion } from "framer-motion";

import type { MediaFile } from "@/types";
import { motionDuration, overlayPanelTransition, overlaySettleTransition } from "@/lib/overlayMotion";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { MusicRowContextMenu, type MusicRowContextMenuState } from "./MusicRowContextMenu";
import { buildCombinedQueuePaths, manualQueueFromCombinedReorder } from "./musicQueueReorder";
import { queueNextSectionLabel } from "./musicQueueSource";
import { PanelTrackRow } from "./right-panel/PanelTrackRow";
import { PanelEmpty } from "./right-panel/PanelEmpty";
import { PanelSectionLabel } from "./right-panel/PanelSectionLabel";
import { NowPlayingSlot } from "./right-panel/NowPlayingSlot";
import { useEntryFileIndex } from "./right-panel/useEntryFileIndex";
import "./right-panel/rightPanel.css";

const MAX_NEXT_UP = 50;

type Props = {
  playingFile: MediaFile | null;
  effectivePlaylist: MediaFile[];
  playlistIndex: number;
  manualQueue: string[];
  queueSource: string | null;
  onPlay: (file: MediaFile) => void;
};

type OpenMenu = (file: MediaFile, x: number, y: number) => void;

/** One queued row in the hand: picked up, moved (pointer y), let go. */
type Hold = {
  start: () => void;
  move: (path: string, y: number) => void;
  end: (path: string, y: number) => void;
};

const artistOf = (f: MediaFile) => f.artist ?? f.albumArtist ?? "Unknown artist";

/** Memo: each re-render re-measures every Reorder row for layout, which the panel's width ease cannot afford. */
export const MusicQueueTab = memo(function MusicQueueTab({
  playingFile,
  effectivePlaylist,
  playlistIndex,
  manualQueue,
  queueSource,
  onPlay,
}: Props) {
  const setManualQueueOrder = useRuforgeStore((s) => s.setManualQueueOrder);
  const [menu, setMenu] = useState<MusicRowContextMenuState | null>(null);
  const [queueScrolled, setQueueScrolled] = useState(false);
  const [queueDragging, setQueueDragging] = useState(false);
  const [slotPath, setSlotPath] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const slotPathRef = useRef<string | null>(null);
  const fileByPath = useEntryFileIndex();
  const reduce = useReducedMotion();
  const settle = motionDuration(reduce, overlaySettleTransition);
  const lift = motionDuration(reduce, overlayPanelTransition);

  const hold = useMemo<Hold>(() => {
    // Pointer moves fire every frame; state changes only when the hand crosses the slot edge.
    const aim = (path: string, y: number) => {
      const slot = slotRef.current?.getBoundingClientRect();
      const next = slot && y < slot.bottom ? path : null;
      if (next !== slotPathRef.current) {
        slotPathRef.current = next;
        setSlotPath(next);
      }
      return next;
    };
    return {
      start: () => setQueueDragging(true),
      move: aim,
      end: (path, y) => {
        const dropped = aim(path, y);
        aim(path, Infinity);
        setQueueDragging(false);
        const file = dropped ? fileByPath.get(dropped) : undefined;
        if (file) onPlay(file);
      },
    };
  }, [fileByPath, onPlay]);

  useEffect(() => {
    if (!queueDragging) return;
    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    document.body.style.cursor = "grabbing";
    document.body.style.userSelect = "none";
    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
    };
  }, [queueDragging]);

  const nextUpPaths = useMemo(
    () => effectivePlaylist.slice(playlistIndex + 1, playlistIndex + 1 + MAX_NEXT_UP).map((f) => f.path),
    [effectivePlaylist, playlistIndex],
  );

  const combinedPaths = useMemo(() => buildCombinedQueuePaths(manualQueue, nextUpPaths), [manualQueue, nextUpPaths]);

  const openMenu: OpenMenu = (file, x, y) => setMenu({ context: { kind: "song", file }, x, y, onPlay: () => onPlay(file) });
  const menuPath = menu?.context.kind === "song" ? menu.context.file.path : null;

  if (!playingFile && combinedPaths.length === 0) {
    return <PanelEmpty title="Nothing in your queue" line="Download or pick music in Explore" />;
  }

  return (
    <>
      <div
        ref={scrollRef}
        className="flex flex-col h-full min-h-0 overflow-y-auto rf-scrollbar"
        onScroll={() => setQueueScrolled((scrollRef.current?.scrollTop ?? 0) > 4)}
      >
        {playingFile && (
          <NowPlayingSlot
            slotRef={slotRef}
            playingFile={playingFile}
            incoming={slotPath ? (fileByPath.get(slotPath) ?? null) : null}
            scrolled={queueScrolled}
            menuOpen={menuPath === playingFile.path}
            artistOf={artistOf}
            label={(text) => <PanelSectionLabel>{text}</PanelSectionLabel>}
            onPlay={() => onPlay(playingFile)}
            onMenu={(x, y) => openMenu(playingFile, x, y)}
          />
        )}

        {combinedPaths.length > 0 && (
          <div className="pb-3">
            <PanelSectionLabel>{queueNextSectionLabel(queueSource)}</PanelSectionLabel>
            <Reorder.Group
              axis="y"
              layoutScroll
              initial={false}
              values={combinedPaths}
              onReorder={(reordered: string[]) => setManualQueueOrder(manualQueueFromCombinedReorder(reordered))}
              className="rf-music-queue-reorder flex flex-col"
              data-dragging={queueDragging ? "true" : "false"}
              data-over-slot={slotPath ? "true" : "false"}
            >
              {combinedPaths.map((path) => {
                const file = fileByPath.get(path);
                if (!file) return null;
                return (
                  <QueueReorderRow
                    key={path}
                    path={path}
                    file={file}
                    active={playingFile?.path === path}
                    menuOpen={menuPath === path}
                    onPlay={onPlay}
                    onMenu={openMenu}
                    hold={hold}
                    held={slotPath === path}
                    settle={settle}
                    lift={lift}
                  />
                );
              })}
            </Reorder.Group>
          </div>
        )}
      </div>

      <MusicRowContextMenu menu={menu} onClose={() => setMenu(null)} />
    </>
  );
});

function QueueReorderRow({
  path,
  file,
  active,
  menuOpen,
  onPlay,
  onMenu,
  hold,
  held,
  settle,
  lift,
}: {
  path: string;
  file: MediaFile;
  active: boolean;
  menuOpen: boolean;
  onPlay: (f: MediaFile) => void;
  onMenu: OpenMenu;
  hold: Hold;
  held: boolean;
  settle: ReturnType<typeof motionDuration>;
  lift: ReturnType<typeof motionDuration>;
}) {
  // The whole row is the handle; a drag that ends over the row still fires its click; this swallows that one click.
  const suppressPlayClickRef = useRef(false);

  const handlePlay = useCallback(() => {
    if (suppressPlayClickRef.current) {
      suppressPlayClickRef.current = false;
      return;
    }
    onPlay(file);
  }, [onPlay, file]);

  return (
    <Reorder.Item
      value={path}
      initial={false}
      layout="position"
      className="list-none"
      data-held={held ? "true" : "false"}
      style={REST_LIFT}
      transition={{ layout: settle, backgroundColor: lift, boxShadow: lift }}
      whileDrag={HELD_LIFT}
      dragTransition={{ power: 0.15, timeConstant: 100 }}
      onDragStart={() => {
        suppressPlayClickRef.current = true;
        hold.start();
      }}
      onDrag={(e) => hold.move(path, pointerY(e))}
      onDragEnd={(e) => hold.end(path, pointerY(e))}
    >
      <PanelTrackRow
        file={file}
        title={file.name}
        artist={artistOf(file)}
        active={active}
        menuOpen={menuOpen}
        onPlay={handlePlay}
        onMenu={(x, y) => onMenu(file, x, y)}
        rowProps={{
          onPointerDown: () => {
            suppressPlayClickRef.current = false;
          },
          // The cover would start a native image drag and steal the pointer.
          onDragStart: (e) => e.preventDefault(),
        }}
      />
    </Reorder.Item>
  );
}

// Same color and alpha 0 at rest so the lift fades in without passing through a lighter mid-tone.
const REST_LIFT = {
  position: "relative",
  zIndex: 0,
  backgroundColor: "rgba(38, 38, 38, 0)",
  boxShadow: "0 10px 24px rgba(0, 0, 0, 0)",
} as const;
const HELD_LIFT = { zIndex: 10, backgroundColor: "rgba(38, 38, 38, 1)", boxShadow: "0 10px 24px rgba(0, 0, 0, 0.55)" };

const pointerY = (e: MouseEvent | TouchEvent | PointerEvent) =>
  "clientY" in e ? e.clientY : (e.changedTouches[0]?.clientY ?? Infinity);

