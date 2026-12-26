import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { applyExplorerLikeClick } from "../../lib/explorerLikeSelection";
import { copyDevCapturePngToClipboard } from "../../lib/copyDevCapturePng";
import { trashDevCapturesWithUndo } from "../../lib/devCaptureTrash";
import { isDevCaptureClip, type DevCaptureEntry } from "../../lib/devCapturesTypes";
import {
  openDevCaptureByName,
  useOpenDevCapture,
  type OpenOrigin,
} from "../../lib/devCaptureViewerStore";
import { exitTransition, motionDuration, overlayPanelTransition } from "../../lib/overlayMotion";
import { SettingsButton } from "../settings/SettingsButton";
import { DevCaptureThumb } from "./DevCaptureThumb";
import "../../styles/capture-grid.css";
import { useGridPage } from "./useGridPage";
import {
  DevCaptureGridContextMenu,
  type DevCaptureGridContextMenuState,
} from "./DevCaptureGridContextMenu";

export function DevCapturesGrid({ entries }: { entries: DevCaptureEntry[] }) {
  const reduceMotion = useReducedMotion();
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [anchorName, setAnchorName] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<DevCaptureGridContextMenuState | null>(null);

  const orderedNames = useMemo(() => entries.map((e) => e.name), [entries]);

  useEffect(() => {
    const live = new Set(orderedNames);
    setSelected((prev) => {
      const next = new Set([...prev].filter((n) => live.has(n)));
      return next.size === prev.size ? prev : next;
    });
    setAnchorName((prev) => (prev && live.has(prev) ? prev : null));
  }, [orderedNames]);

  const selectedNames = useMemo(
    () => orderedNames.filter((n) => selected.has(n)),
    [orderedNames, selected],
  );

  const handleSelect = useCallback(
    (name: string, mods: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) => {
      const result = applyExplorerLikeClick(orderedNames, selected, anchorName, name, mods);
      setSelected(result.selected);
      setAnchorName(result.anchorPath);
    },
    [orderedNames, selected, anchorName],
  );

  const handleDelete = useCallback(
    (clickedName: string) => {
      const targets = selected.has(clickedName) ? selectedNames : [clickedName];
      setSelected(new Set());
      setAnchorName(null);
      void trashDevCapturesWithUndo(targets);
    },
    [selected, selectedNames],
  );

  const handleContextMenu = useCallback(
    (name: string, e: React.MouseEvent) => {
      if (!selected.has(name)) {
        setSelected(new Set([name]));
        setAnchorName(name);
      }
      setContextMenu({ x: e.clientX, y: e.clientY });
    },
    [selected],
  );

  const handleCopySelected = useCallback(async () => {
    const name = selectedNames[0];
    if (!name) return;
    try {
      await copyDevCapturePngToClipboard(name);
    } catch (e) {
      console.error("[dev-captures] clipboard copy failed", e);
    }
  }, [selectedNames]);

  // Opening is not selecting; only the range anchor moves, so shift-click after closing extends from here.
  const openCapture = useCallback((name: string, kind: OpenOrigin["kind"], el?: Element | null) => {
    setAnchorName(name);
    void openDevCaptureByName(name, { kind, el });
  }, []);

  // Paging reveals the open shot, so the close morph always finds its thumb (the host scrolls to it).
  const openName = useOpenDevCapture()?.name ?? null;
  const indexByName = useMemo(() => new Map(entries.map((e, i) => [e.name, i])), [entries]);
  const revealIndex = openName == null ? null : (indexByName.get(openName) ?? null);
  const page = useGridPage(entries.length, revealIndex);

  const footerRef = useRef<HTMLDivElement>(null);
  const lessPendingRef = useRef(false);
  const handleShowLess = () => {
    lessPendingRef.current = true;
    page.showLess();
  };
  const handleExitComplete = () => {
    if (!lessPendingRef.current) return;
    lessPendingRef.current = false;
    footerRef.current?.scrollIntoView({ block: "nearest" });
  };

  const selectedIsClip = selectedNames.length === 1 && isDevCaptureClip(selectedNames[0]!);

  if (entries.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-stone-500">
        nothing here yet. hover the ruforge icon top-left and capture one.
      </p>
    );
  }

  return (
    <>
      <div className="mb-3 flex min-h-8 items-center text-[12px] text-stone-500">
        {selected.size > 0 ? `${selected.size} selected` : `${entries.length} captures`}
      </div>

      <div ref={page.gridRef} className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">
        <AnimatePresence initial={false} onExitComplete={handleExitComplete}>
          {entries.slice(0, page.visible).map((entry, i) => (
            <motion.div
              key={entry.name}
              initial={{ opacity: 0, y: 8 }}
              animate={{
                opacity: 1,
                y: 0,
                transition: {
                  ...motionDuration(reduceMotion, overlayPanelTransition),
                  delay: reduceMotion ? 0 : 0.02 * Math.min(Math.max(0, i - page.batchStart), 8),
                },
              }}
              exit={{ opacity: 0, transition: exitTransition(reduceMotion, overlayPanelTransition) }}
            >
              <DevCaptureThumb
                entry={entry}
                selected={selected.has(entry.name)}
                onSelect={handleSelect}
                onDelete={handleDelete}
                onOpen={openCapture}
                onContextMenu={handleContextMenu}
                selectedNames={selectedNames}
              />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {page.remaining > 0 || page.canShowLess ? (
        <div ref={footerRef} className="mt-3 flex items-center gap-2">
          {page.remaining > 0 ? (
            <SettingsButton data-rf-capture-more data-rf-remaining={page.remaining} onClick={page.showMore}>
              Show {page.nextStep} more
            </SettingsButton>
          ) : null}
          {page.canShowLess ? (
            <SettingsButton className="rf-settings-btn--ghost" onClick={handleShowLess}>
              Show less
            </SettingsButton>
          ) : null}
        </div>
      ) : null}

      <DevCaptureGridContextMenu
        menu={contextMenu}
        selectedCount={selected.size}
        clip={selectedIsClip}
        onOpen={() => {
          const name = selectedNames[0];
          if (name) openCapture(name, "menu", document.querySelector(`[data-rf-capture-name="${CSS.escape(name)}"]`));
        }}
        onCopy={() => void handleCopySelected()}
        onDelete={() => {
          setSelected(new Set());
          setAnchorName(null);
          void trashDevCapturesWithUndo(selectedNames);
        }}
        onClearSelection={() => {
          setSelected(new Set());
          setAnchorName(null);
        }}
        onClose={() => setContextMenu(null)}
      />
    </>
  );
}
