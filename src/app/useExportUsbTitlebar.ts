import { useCallback } from "react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useRemovableDrives } from "@/hooks/useRemovableDrives";
import { buildEntireLibraryExportPreset } from "@/lib/exportSelection";
import { resolveExportDestForUsbOpen } from "@/lib/exportDestResolve";

export function useExportUsbTitlebar() {
  const notify = useRuforgeStore((s) => s.notify);
  const openExportPanel = useRuforgeStore((s) => s.openExportPanel);
  const { removableDrives, defaultRemovableDest } = useRemovableDrives();
  const hasRemovableDrive = removableDrives.length > 0;

  const handleExportUsbTitlebar = useCallback(async () => {
    const { fetchEntries } = useRuforgeStore.getState();
    let galleryEntries = useRuforgeStore.getState().entries;
    if (galleryEntries.length === 0) {
      await fetchEntries({ manageLoadingStart: false, skipPosterBackfill: true });
      galleryEntries = useRuforgeStore.getState().entries;
    }
    const preset = buildEntireLibraryExportPreset(galleryEntries);
    const initialDestDir = await resolveExportDestForUsbOpen(defaultRemovableDest);
    if (!preset) {
      openExportPanel({
        paths: [],
        label: "Export",
        initialDestDir,
      });
      notify("Library is empty. Scan or download first.", "warning");
      return;
    }
    openExportPanel({
      ...preset,
      initialDestDir,
    });
  }, [defaultRemovableDest, openExportPanel, notify]);

  return { handleExportUsbTitlebar, hasRemovableDrive };
}
