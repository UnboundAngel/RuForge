import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { galleryScrollChromeAmount } from "../../lib/galleryScrollChrome";
import { useRuforgeStore } from "../../store/ruforgeStore";
import { useCreatorPage } from "./creatorPageStore";

/** Fades the Library header and pushes the scroll chrome amount to the store as the list scrolls. */
export function useLibraryScrollChrome() {
  const libraryScrollRef = useRef<HTMLDivElement>(null);
  const libraryHeaderRef = useRef<HTMLDivElement>(null);
  const scrollRafRef = useRef(0);
  const pushedChromeRef = useRef(0);
  const homeScrollTopRef = useRef(0);
  const setGalleryScrollChrome = useRuforgeStore((s) => s.setGalleryScrollChrome);

  const applyLibraryHeaderChrome = useCallback((amount: number) => {
    const header = libraryHeaderRef.current;
    if (!header) return;
    const opacity = 1 - amount;
    header.style.opacity = String(opacity);
    header.style.transform = amount > 0 ? `translateY(${-amount * 12}px)` : "";
    header.style.pointerEvents = opacity < 0.05 ? "none" : "";
    if (opacity < 0.05) header.setAttribute("aria-hidden", "true");
    else header.removeAttribute("aria-hidden");
  }, []);

  const pushGalleryChrome = useCallback(
    (amount: number) => {
      const quantized = Math.round(amount * 50) / 50;
      const prev = pushedChromeRef.current;
      if (prev >= 1 && quantized >= 1) return;
      if (prev <= 0 && quantized <= 0) return;
      if (quantized === prev) return;
      pushedChromeRef.current = quantized;
      setGalleryScrollChrome(quantized);
    },
    [setGalleryScrollChrome],
  );

  const resetChrome = useCallback(() => {
    pushedChromeRef.current = 0;
    setGalleryScrollChrome(0);
    applyLibraryHeaderChrome(0);
  }, [setGalleryScrollChrome, applyLibraryHeaderChrome]);

  const handleLibraryScroll = useCallback(() => {
    const el = libraryScrollRef.current;
    if (!el) return;
    // Read live: the scroll that clamps on entering a creator or tag page must not overwrite the saved spot.
    const page = useCreatorPage.getState();
    if (!page.creator && !page.tagId) homeScrollTopRef.current = el.scrollTop;
    if (scrollRafRef.current) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = 0;
      const amount = galleryScrollChromeAmount(el.scrollTop);
      applyLibraryHeaderChrome(amount);
      pushGalleryChrome(amount);
    });
  }, [applyLibraryHeaderChrome, pushGalleryChrome]);

  const chromeSyncedRef = useRef(false);
  useLayoutEffect(() => {
    // A fresh scroller sits at 0, and reading scrollTop mid-commit forces layout of the whole
    // Library on every mode switch.
    const scrollTop = chromeSyncedRef.current ? (libraryScrollRef.current?.scrollTop ?? 0) : 0;
    chromeSyncedRef.current = true;
    const amount = galleryScrollChromeAmount(scrollTop);
    applyLibraryHeaderChrome(amount);
    // Force a store write even if the local ref thinks we are already at 0/1
    // (HMR or tab remount can leave galleryScrollChrome stale).
    pushedChromeRef.current = Number.NaN;
    pushGalleryChrome(amount);
  }, [applyLibraryHeaderChrome, pushGalleryChrome]);

  useEffect(
    () => () => {
      if (scrollRafRef.current) cancelAnimationFrame(scrollRafRef.current);
      setGalleryScrollChrome(0);
    },
    [setGalleryScrollChrome],
  );

  return { libraryScrollRef, libraryHeaderRef, homeScrollTopRef, resetChrome, handleLibraryScroll };
}
