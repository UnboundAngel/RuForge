import { useEffect, useRef, useState } from "react";
import { navShellFadeTransition } from "@/lib/overlayMotion";
import type { NavMode } from "@/store/types";

const NAV_SHELL_EXIT_MS = navShellFadeTransition.duration * 1000;
const navShellEnterTransition = { ...navShellFadeTransition, delay: navShellFadeTransition.duration };

export function useNavShells(navMode: NavMode) {
  // The incoming mode shell mounts under the outgoing one while it fades, but native
  // webviews cannot fade, so they wait out the exit before showing, as they did before.
  const [navSurfacesMode, setNavSurfacesMode] = useState(navMode);
  const navSurfacesReady = navSurfacesMode === navMode;
  useEffect(() => {
    if (navSurfacesReady) return;
    const t = window.setTimeout(() => setNavSurfacesMode(navMode), NAV_SHELL_EXIT_MS);
    return () => window.clearTimeout(t);
  }, [navMode, navSurfacesReady]);
  // Each mode shell mounts on its first visit and then stays alive behind <Activity>, so
  // switching back is a fade instead of a full rebuild of the Library or Music tree.
  const bootNavModeRef = useRef(navMode);
  const [musicShellMounted, setMusicShellMounted] = useState(navMode === "music");
  const [defaultShellMounted, setDefaultShellMounted] = useState(navMode === "default");
  if (navMode === "music" && !musicShellMounted) setMusicShellMounted(true);
  if (navMode === "default" && !defaultShellMounted) setDefaultShellMounted(true);
  const shellMotion = (mode: NavMode) => ({
    initial: bootNavModeRef.current === mode ? false : { opacity: 0 },
    animate:
      navMode === mode
        ? { opacity: 1, transition: navShellEnterTransition }
        : { opacity: 0, transition: navShellFadeTransition },
  });
  // Stays visible through the outgoing fade; navSurfacesMode lags navMode by exactly that.
  const shellActivity = (mode: NavMode) =>
    navMode === mode || navSurfacesMode === mode ? "visible" : "hidden";

  return { navSurfacesReady, musicShellMounted, defaultShellMounted, shellMotion, shellActivity };
}
