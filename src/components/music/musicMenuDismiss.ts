import { useEffect, type RefObject } from "react";

export function dismissMusicMenuPointer(e: React.MouseEvent | MouseEvent) {
  e.preventDefault();
  e.stopPropagation();
}

export function useMusicMenuEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const handle = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // An open menu owns Escape, so it does not also close the dialog or page under it.
      e.stopPropagation();
      onClose();
    };
    document.addEventListener("keydown", handle);
    return () => document.removeEventListener("keydown", handle);
  }, [open, onClose]);
}

export function useMusicMenuOutsideDismiss(
  open: boolean,
  containerRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  opts?: { capture?: boolean; preventDefault?: boolean },
) {
  useEffect(() => {
    if (!open) return;
    const handle = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        if (opts?.preventDefault !== false) dismissMusicMenuPointer(e);
        onClose();
      }
    };
    document.addEventListener("mousedown", handle, { capture: opts?.capture ?? true });
    return () => document.removeEventListener("mousedown", handle, { capture: opts?.capture ?? true });
  }, [open, onClose, containerRef, opts?.capture, opts?.preventDefault]);
}
