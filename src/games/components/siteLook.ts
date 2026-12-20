import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { guideHost, type SitePreview } from "../lib/guides";

const icons = new Map<string, Promise<string | null>>();

/** Matches the Rust cache key: shared project hosts are one site per first path segment. */
function siteKey(url: string): string {
  const host = guideHost(url);
  if (!/\.(github|gitlab)\.io$/.test(host)) return host;
  try {
    return `${host}/${new URL(url).pathname.split("/")[1] ?? ""}`;
  } catch {
    return host;
  }
}

/** One Rust lookup per site per session; the icon arrives as a data URL. */
function loadIcon(url: string): Promise<string | null> {
  const key = siteKey(url);
  let icon = icons.get(key);
  if (!icon) {
    icon = invoke<{ icon?: string | null }>("guides_site_icon", { url })
      .then((r) => r.icon ?? null)
      .catch(() => null);
    icons.set(key, icon);
  }
  return icon;
}

/** The site's favicon as a data URL, null when it has none, undefined while it loads. */
export function useSiteIcon(url: string | null): string | null | undefined {
  const key = url ? siteKey(url) : "";
  const [state, setState] = useState<{ key: string; icon: string | null } | null>(null);
  useEffect(() => {
    if (!url) return;
    let live = true;
    void loadIcon(url).then((icon) => {
      if (live) setState({ key: siteKey(url), icon });
    });
    return () => {
      live = false;
    };
  }, [url]);
  if (!url) return null;
  return state?.key === key ? state.icon : undefined;
}

const colors = new Map<string, Promise<string | null>>();

/** Saturated pixels outvote the greys and whites most favicons are padded with. */
function iconColor(src: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const size = 24;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return resolve(null);
      ctx.drawImage(img, 0, 0, size, size);
      let px: Uint8ClampedArray;
      try {
        px = ctx.getImageData(0, 0, size, size).data;
      } catch {
        return resolve(null);
      }
      let r = 0;
      let g = 0;
      let b = 0;
      let w = 0;
      for (let i = 0; i < px.length; i += 4) {
        const a = px[i + 3] / 255;
        if (a < 0.5) continue;
        const max = Math.max(px[i], px[i + 1], px[i + 2]);
        const min = Math.min(px[i], px[i + 1], px[i + 2]);
        const sat = max === 0 ? 0 : (max - min) / max;
        const weight = a * (0.04 + sat * sat) * (max > 40 ? 1 : 0.2);
        r += px[i] * weight;
        g += px[i + 1] * weight;
        b += px[i + 2] * weight;
        w += weight;
      }
      resolve(w > 0 ? `rgb(${Math.round(r / w)} ${Math.round(g / w)} ${Math.round(b / w)})` : null);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** The favicon's dominant color, null when there is no icon or it has no color to give. */
export function useSiteColor(url: string | null): string | null {
  const icon = useSiteIcon(url);
  const key = url ? siteKey(url) : "";
  const [state, setState] = useState<{ key: string; color: string | null } | null>(null);
  useEffect(() => {
    if (!url || !icon) return;
    let live = true;
    let color = colors.get(key);
    if (!color) {
      color = iconColor(icon);
      colors.set(key, color);
    }
    void color.then((c) => {
      if (live) setState({ key, color: c });
    });
    return () => {
      live = false;
    };
  }, [url, icon, key]);
  return state?.key === key ? state.color : null;
}

export function fetchSitePreview(url: string): Promise<SitePreview> {
  return invoke<SitePreview>("guides_site_preview", { url });
}
