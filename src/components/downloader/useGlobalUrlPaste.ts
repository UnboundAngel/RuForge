import { useEffect, type RefObject } from "react";
import { isTypingTarget } from "../../hooks/useHotkeys";
import { useRuforgeStore } from "../../store/ruforgeStore";
import { globalPasteUrl } from "./globalUrlPaste";

/** Ctrl+V anywhere on Downloads fills the link box, so it does not need a click first. */
export function useGlobalUrlPaste(
  fieldRef: RefObject<HTMLInputElement | null>,
  onUrl: (url: string) => void,
): void {
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (e.defaultPrevented) return;
      const s = useRuforgeStore.getState();
      const field = fieldRef.current;
      const url = globalPasteUrl(e.clipboardData?.getData("text") ?? "", {
        downloadsShowing: s.downloaderOpen && !s.downloaderDuplicateDialogOpen,
        inTextField: isTypingTarget(e.target),
        // offsetParent is null while the box is display:none below 700px wide.
        fieldShown: Boolean(field?.isConnected && field.offsetParent),
      });
      if (!url) return;
      e.preventDefault();
      onUrl(url);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [fieldRef, onUrl]);
}
