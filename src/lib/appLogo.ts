import { useEffect, useMemo, useSyncExternalStore } from "react";
import { invoke } from "@tauri-apps/api/core";
import releaseLogo from "@/assets/brand/ruforge-logo.svg";
import releaseLogoSmall from "@/assets/brand/ruforge-logo-small.svg";
import releaseLogo16 from "@/assets/brand/ruforge-logo-16.svg";
import devLogo from "@/assets/brand/ruforge-logo-dev.svg?raw";
import devLogoSmall from "@/assets/brand/ruforge-logo-dev-small.svg?raw";
import devLogo16 from "@/assets/brand/ruforge-logo-dev-16.svg?raw";
import { useRuforgeStore } from "@/store/ruforgeStore";

/** Dev builds show the dev icon everywhere, like the taskbar, so they never pass for the release. */
const RELEASE_LOGOS = [releaseLogo16, releaseLogoSmall, releaseLogo];
const DEV_LOGOS = [devLogo16, devLogoSmall, devLogo];

// The master's hairlines blur below ~40 px, so small renders get the simplified variants.
function variantFor(px: number): number {
  return px <= 20 ? 0 : px <= 32 ? 1 : 2;
}

const HEX_COLOR = /^#[0-9a-f]{3,8}$/i;

function readAccent(): string {
  return document.documentElement.style.getPropertyValue("--accent").trim();
}

function subscribeAccent(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
  return () => observer.disconnect();
}

// An img-loaded SVG cannot see the page's CSS, so the dev tile gets the live accent on its root.
function devLogoUrl(svg: string, accent: string): string {
  const themed = HEX_COLOR.test(accent) ? svg.replace("<svg ", `<svg style="--accent: ${accent}" `) : svg;
  return `data:image/svg+xml,${encodeURIComponent(themed)}`;
}

function useLogoFor(px: number): string {
  const accent = useSyncExternalStore(subscribeAccent, readAccent);
  const variant = variantFor(px);
  return useMemo(
    () => (import.meta.env.DEV ? devLogoUrl(DEV_LOGOS[variant], accent) : RELEASE_LOGOS[variant]),
    [variant, accent],
  );
}

// Rust draws the candidate onto the tile from `src-tauri/icons/dev/candidate.png`, so a new file
// under that name shows here as soon as the toggle turns on again, with no rebuild.
let candidateLogo: string | null = null;
let loading = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Rereads the candidate; the previous one stays on screen until the new one arrives. */
export function loadCandidateLogo() {
  if (loading) return;
  loading = true;
  invoke<string>("candidate_app_icon_png")
    .then((url) => {
      candidateLogo = url;
      listeners.forEach((l) => l());
    })
    .catch((e) => console.warn("candidate app icon:", e))
    .finally(() => {
      loading = false;
    });
}

/**
 * `px` is the rendered CSS size, which picks the variant drawn for it. Settings > Debugging can
 * swap in the candidate icon under trial; release builds never do.
 */
export function useAppLogo(px = Infinity): string {
  const candidate = useRuforgeStore((s) => import.meta.env.DEV && s.settings.candidateAppIcon === true);
  const url = useSyncExternalStore(subscribe, () => candidateLogo);
  const logo = useLogoFor(px);
  useEffect(() => {
    if (candidate && !candidateLogo) loadCandidateLogo();
  }, [candidate]);
  return candidate && url ? url : logo;
}
