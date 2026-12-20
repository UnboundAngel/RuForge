import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AnimatePresence } from "motion/react";
import { copyDevCapturePngBytesToClipboard } from "@/lib/copyDevCapturePng";
import { captureMainWindowDev, listDevCaptures, readDevCapturePng } from "@/lib/devCaptureIpc";
import { notifyDevCapturesChanged } from "@/lib/devCapturesEvents";
import { isDevCaptureEnabled } from "@/lib/devCaptureGate";
import {
  closeDevCaptureViewer,
  finishCloseDevCaptureViewer,
  openDevCaptureByName,
  setDevCaptureViewerMode,
  useDevCaptureViewer,
  useOpenDevCapture,
} from "@/lib/devCaptureViewerStore";
import { isDevCaptureClip, type DevCaptureEntry } from "@/lib/devCapturesTypes";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { DevCaptureAnnotateModal } from "./DevCaptureAnnotateModal";
import { DevCaptureViewerHost } from "./viewer/DevCaptureViewerHost";
import { DevCaptureChromeContext } from "./devCaptureChromeContext";
import {
  DevCaptureSavedToast,
  type DevCaptureToastItem,
} from "./DevCaptureSavedToast";
import { DevCaptureToastMorph } from "./DevCaptureToastMorph";

export type DevCaptureDelivery = "toast" | "island";

export type DevCaptureIslandResult = {
  entry: DevCaptureEntry;
  previewSrc: string;
  contextLabel: string;
};

function nextToastId(): string {
  return `dc-toast-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

type MorphState = {
  previewSrc: string;
  blobUrl: string;
  item: DevCaptureToastItem;
  from: DOMRect;
};

export function DevCaptureChromeProvider({ children }: { children: ReactNode }) {
  const showDebuggingSettings = useRuforgeStore((s) => s.settings.showDebuggingSettings);
  const chromeEnabled = isDevCaptureEnabled(showDebuggingSettings);
  const stackRef = useRef<HTMLDivElement>(null);
  const [toasts, setToasts] = useState<DevCaptureToastItem[]>([]);
  const [morph, setMorph] = useState<MorphState | null>(null);
  const [morphHandoffId, setMorphHandoffId] = useState<string | null>(null);
  const [lastCapture, setLastCapture] = useState<DevCaptureEntry | null>(null);
  const [capturing, setCapturing] = useState(false);
  const viewerEntry = useOpenDevCapture();
  const editing = useDevCaptureViewer((s) => s.mode === "edit");
  const editEntry = editing && viewerEntry && !isDevCaptureClip(viewerEntry.name) ? viewerEntry : null;

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // The island lives in its own overlay window, so no element of it can be measured from here.
  const openFromIsland = useCallback((entry: DevCaptureEntry) => {
    void openDevCaptureByName(entry.name, { kind: "island" });
  }, []);

  const openFromToast = useCallback(
    (entry: DevCaptureEntry, el?: Element | null, toastId?: string) => {
      void openDevCaptureByName(entry.name, { kind: "toast", el });
      if (toastId) dismissToast(toastId);
    },
    [dismissToast],
  );

  // The newest name comes from disk, not `lastCapture`, which can point at a shot deleted since.
  const openLastCapture = useCallback(async () => {
    try {
      const list = await listDevCaptures();
      if (list[0]) await openDevCaptureByName(list[0].name, { kind: "trigger" }, { mode: "edit" });
    } catch (e) {
      console.error("[dev-capture] list for edit-last failed", e);
    }
  }, []);

  // Edit-last opens straight into markup, so leaving markup leaves the viewer too.
  const leaveEdit = useCallback(() => {
    if (useDevCaptureViewer.getState().origin?.kind === "trigger") closeDevCaptureViewer();
    else setDevCaptureViewerMode("view");
  }, []);

  const handleAnnotateSaved = useCallback(() => {
    leaveEdit();
    notifyDevCapturesChanged();
  }, [leaveEdit]);

  const goToDevCaptures = useCallback(() => {
    const st = useRuforgeStore.getState();
    st.setActiveTab("settings");
    st.setSettingsTab("debugging");
  }, []);

  useEffect(() => {
    if (!chromeEnabled) {
      setLastCapture(null);
      // The host unmounts with the chrome, so nothing would finish a close morph.
      finishCloseDevCaptureViewer();
      return;
    }
    let cancelled = false;
    void listDevCaptures()
      .then((list) => {
        if (!cancelled && list.length > 0) setLastCapture(list[0]);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [chromeEnabled]);

  const commitToast = useCallback((item: DevCaptureToastItem, blobUrl?: string) => {
    setToasts((prev) => [item, ...prev]);
    setMorphHandoffId(item.id);
    setMorph(null);
    if (blobUrl) URL.revokeObjectURL(blobUrl);
  }, []);

  const captureFromTrigger = useCallback(
    async (
      fromRect: DOMRect,
      screenLabel: string,
      delivery: DevCaptureDelivery = "toast",
    ): Promise<DevCaptureEntry | DevCaptureIslandResult | null> => {
      if (!chromeEnabled || capturing) return null;
      setCapturing(true);
      try {
        const result = await captureMainWindowDev(screenLabel);
        const entry: DevCaptureEntry = {
          path: result.path,
          name: result.name,
          modifiedMs: result.modifiedMs,
        };
        const pngBytes = await readDevCapturePng(result.name);
        void copyDevCapturePngBytesToClipboard(pngBytes).catch((e) => {
          console.error("[dev-capture] clipboard copy failed", e);
        });
        setLastCapture(entry);
        notifyDevCapturesChanged();

        const blobUrl = URL.createObjectURL(new Blob([pngBytes], { type: "image/png" }));

        if (delivery === "island") {
          return { entry, previewSrc: blobUrl, contextLabel: screenLabel };
        }

        const item: DevCaptureToastItem = {
          id: nextToastId(),
          entry,
          contextLabel: screenLabel,
          width: result.width,
          height: result.height,
        };
        setMorph((prev) => {
          if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
          return {
            previewSrc: blobUrl,
            blobUrl,
            item,
            from: fromRect,
          };
        });
        return entry;
      } catch (e) {
        console.error("[dev-capture] capture failed", e);
        return null;
      } finally {
        setCapturing(false);
      }
    },
    [chromeEnabled, capturing],
  );

  const handleMorphDone = useCallback(() => {
    if (morph) commitToast(morph.item, morph.blobUrl);
  }, [morph, commitToast]);

  const value = useMemo(
    () => ({
      captureFromTrigger,
      capturing,
      hasLastCapture: lastCapture != null,
      openLastCapture,
      openCapture: openFromIsland,
      goToDevCaptures,
    }),
    [captureFromTrigger, capturing, lastCapture, openLastCapture, openFromIsland, goToDevCaptures],
  );

  return (
    <DevCaptureChromeContext.Provider value={value}>
      {children}

      {chromeEnabled ? (
      <div
        ref={stackRef}
        className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-max max-w-[calc(100vw-2rem)] flex-col-reverse items-end gap-2"
      >
        <div
          data-dev-capture-toast-slot
          className="pointer-events-none h-0 w-0 shrink-0 opacity-0"
          aria-hidden
        />
        <AnimatePresence>
          {toasts.map((item) => (
            <DevCaptureSavedToast
              key={item.id}
              item={item}
              onOpen={openFromToast}
              onDismiss={dismissToast}
              skipEntrance={item.id === morphHandoffId}
            />
          ))}
        </AnimatePresence>
      </div>
      ) : null}

      {chromeEnabled && morph ? (
        <DevCaptureToastMorph
          payload={{
            previewSrc: morph.previewSrc,
            item: morph.item,
            from: morph.from,
            stackEl: stackRef.current,
          }}
          onDone={handleMorphDone}
        />
      ) : null}

      {chromeEnabled ? (
        <>
          <DevCaptureViewerHost />
          <DevCaptureAnnotateModal entry={editEntry} onClose={leaveEdit} onSaved={handleAnnotateSaved} />
        </>
      ) : null}
    </DevCaptureChromeContext.Provider>
  );
}
