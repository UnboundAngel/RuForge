import { invoke } from "@tauri-apps/api/core";
import { libraryConfigToStoreFields, type LibraryConfig } from "@/lib/libraryConfig";
import { dirKey, isPathInside } from "@/lib/pathKey";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { setDroppedFiles } from "./musicDroppedFiles";

/** What a File Explorer drop held, from `expand_drop`. */
export type ExplorerDrop = {
  audio: string[];
  images: string[];
  folders: { path: string; name: string }[];
  newRoots: string[];
};

type WebView2Bridge = { postMessageWithAdditionalObjects?: (message: string, objects: FileList) => void };

// WebKitGTK has no bridge for the page's files; the host parks the drop under this fixed id.
const LINUX_DROP_ID = "linux-drop";
const POLL_MS = 25;
const POLL_TRIES = 40;

function outermost(roots: string[]): string[] {
  const keys = roots.map(dirKey);
  return roots.filter(
    (root, i) =>
      keys.indexOf(keys[i]) === i && !roots.some((other, j) => keys[j] !== keys[i] && isPathInside(root, other)),
  );
}

// One config write for every new folder: the store action reads the list before its own write
// lands, so calling it once per folder would keep only the last one.
async function linkRoots(roots: string[]) {
  const top = outermost(roots);
  if (top.length === 0) return;
  const store = useRuforgeStore.getState();
  const cfg = await invoke<LibraryConfig>("library_set_config", {
    patch: { extraScanDirs: [...store.libraryScanDirs, ...top] },
  });
  useRuforgeStore.setState(libraryConfigToStoreFields(cfg));
  void useRuforgeStore.getState().fetchEntries({ manageLoadingStart: false });
}

/**
 * Real paths for the files in a native drop. Must be called inside the drop handler: the post
 * runs before the first await, while the browser still lets the page read the files.
 */
export async function readExplorerDrop(files: FileList): Promise<ExplorerDrop | null> {
  const bridge = (window as { chrome?: { webview?: WebView2Bridge } }).chrome?.webview;
  if (files.length === 0) return null;
  let id = LINUX_DROP_ID;
  if (bridge?.postMessageWithAdditionalObjects) {
    id = crypto.randomUUID();
    bridge.postMessageWithAdditionalObjects(`rf-file-drop:${id}`, files);
  } else if (!/Linux/.test(navigator.userAgent)) {
    return null;
  }
  let drop: ExplorerDrop | null = null;
  for (let i = 0; i < POLL_TRIES && !drop; i++) {
    drop = await invoke<ExplorerDrop | null>("expand_drop", { id });
    if (!drop) await new Promise((r) => setTimeout(r, POLL_MS));
  }
  if (!drop) return null;
  setDroppedFiles(drop.audio);
  try {
    await linkRoots(drop.newRoots);
  } catch (e) {
    console.error(e);
    useRuforgeStore.getState().notify("Could not add the dropped folder to your library");
  }
  return drop;
}
