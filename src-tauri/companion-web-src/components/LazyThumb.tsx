import { useEffect, useRef, useState, type ReactNode } from "react";

type Props = {
  id: string;
  hasThumb: boolean;
  thumbV?: number;
  className?: string;
  /** Edge in px the server should serve; rows keep the 256 default, big surfaces ask for more. */
  size?: ArtSize;
  children?: ReactNode;
};

export type ArtSize = 256 | 640 | 1024;

/** Cookie-authenticated, so no token round trip; `v` makes the URL immutable for the HTTP and service worker caches. */
export function artUrl(id: string, v?: number, size: ArtSize = 256): string {
  // `sq` retires covers cached before they were cut square; the phone keeps `v` URLs forever.
  // The default size omits `w` so existing cached 256 URLs stay hits.
  const w = size === 256 ? "" : `&w=${size}`;
  return `/art/${encodeURIComponent(id)}?v=${v ?? 0}&sq=1${w}`;
}

// Loads run a few at a time: a fast scroll past a long grid would otherwise fire every request at once and stall the ones on screen.
const MAX_ACTIVE = 4;
const SLOT_TIMEOUT_MS = 8000;
let active = 0;
let held = false;
const queue: Array<(release: () => void) => void> = [];
// Covers already decoded this session come straight from the memory cache: no slot, no shimmer, no fade.
const shown = new Set<string>();

/** While the tab pages move, queued art waits: a request and decode mid-drag costs frames. */
export function holdArt(on: boolean) {
  if (held === on) return;
  held = on;
  if (!on) pump();
}

function pump() {
  while (!held && active < MAX_ACTIVE && queue.length > 0) {
    // Newest first: after a scroll, what is on screen now matters more than what was passed.
    const grant = queue.pop()!;
    active++;
    let done = false;
    const timer = window.setTimeout(() => release(), SLOT_TIMEOUT_MS);
    const release = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      active--;
      pump();
    };
    grant(release);
  }
}

/** Returns a cancel that only drops the request while it is still waiting for a slot. */
function acquireSlot(grant: (release: () => void) => void): () => void {
  queue.push(grant);
  pump();
  return () => {
    const i = queue.indexOf(grant);
    if (i >= 0) queue.splice(i, 1);
  };
}

export function LazyThumb({ id, hasThumb, thumbV, className, size, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const known = hasThumb && shown.has(artUrl(id, thumbV, size));
  const [src, setSrc] = useState<string | null>(known ? artUrl(id, thumbV, size) : null);
  const [loaded, setLoaded] = useState(known);
  const instant = useRef(known);
  const [failed, setFailed] = useState(false);
  const release = useRef<(() => void) | null>(null);

  const settle = () => {
    release.current?.();
    release.current = null;
  };

  useEffect(() => {
    setFailed(false);
    const url = artUrl(id, thumbV, size);
    if (hasThumb && shown.has(url)) {
      instant.current = true;
      setSrc(url);
      setLoaded(true);
      return;
    }
    instant.current = false;
    setLoaded(false);
    setSrc(null);
    if (!hasThumb) return;

    const el = ref.current;
    if (!el) return;
    let cancelled = false;
    let cancelSlot: (() => void) | null = null;
    let started = false;
    const load = () => {
      cancelSlot = acquireSlot((done) => {
        cancelSlot = null;
        started = true;
        release.current = done;
        if (!cancelled) setSrc(artUrl(id, thumbV, size));
      });
    };

    if (!("IntersectionObserver" in window)) {
      load();
      return () => { cancelled = true; cancelSlot?.(); settle(); };
    }
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries[entries.length - 1]?.isIntersecting;
        if (visible && !cancelSlot && !started && !cancelled) load();
        else if (!visible && cancelSlot) {
          cancelSlot();
          cancelSlot = null;
        }
      },
      { rootMargin: "200px" },
    );
    obs.observe(el);
    return () => {
      cancelled = true;
      cancelSlot?.();
      obs.disconnect();
      settle();
    };
  }, [id, hasThumb, thumbV, size]);

  const showImg = src !== null && !failed;
  const waiting = hasThumb && !failed && !loaded;

  return (
    <div ref={ref} className={className}>
      {showImg ? (
        <img
          ref={(img) => {
            if (img?.complete && img.naturalWidth > 0) {
              shown.add(img.getAttribute("src") ?? "");
              setLoaded(true);
            }
          }}
          className={`thumb-img${loaded ? (instant.current ? "" : " thumb-img--in") : " thumb-img--wait"}`}
          src={src}
          decoding="async"
          alt=""
          draggable={false}
          onLoad={(e) => {
            shown.add(e.currentTarget.getAttribute("src") ?? "");
            setLoaded(true);
            settle();
          }}
          onError={() => {
            setFailed(true);
            settle();
          }}
        />
      ) : null}
      {waiting ? <span className="ph-skel" aria-hidden /> : null}
      {!hasThumb || failed ? children : null}
    </div>
  );
}
