import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { openDiscordInvite } from "@/lib/discordInvite";
import { parseWhatsNew } from "@/lib/whatsNew";
import { BrandIcon } from "../icons/BrandIcon";
import { PageSwap, type SwapDirection } from "../motion/PageSwap";
import { SettingsModalShell } from "../settings/SettingsModalShell";
import { useSystemCenterStore } from "../system-center/systemCenterStore";
import { UpdaterReleaseNotesMarkdown } from "../UpdaterLayers";
import { AREAS, FALLBACK_AREA } from "./areas";
import { TileGrid } from "./WhatsNewFeatures";
import { WhatsNewPreview } from "./WhatsNewPreview";
import { openAchievementCard } from "../achievements/openAchievements";
import { AchievementsBanner } from "./AchievementsBanner";
import { WhatsNewSnow } from "./WhatsNewSnow";
import { WhatsNewPill } from "./WhatsNewPill";
import { WhatsNewFoldFace } from "./WhatsNewPillRow";
import { closeOverlays } from "./closeOverlays";

// The Christmas special dresses up its own notes only; later releases open plain.
const CHRISTMAS_VERSION = "0.11.1";

const FADE_TOP = "[mask-image:linear-gradient(to_bottom,transparent_0,black_28px)]";
const FADE_BOTTOM = "[mask-image:linear-gradient(to_bottom,black_calc(100%-28px),transparent)]";
const FADE_BOTH = "[mask-image:linear-gradient(to_bottom,transparent_0,black_28px,black_calc(100%-28px),transparent)]";

/** Own scroller so the edge fades appear only on the sides that still have hidden content. */
function FadeScroll({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ top: false, bottom: false });
  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const top = el.scrollTop > 2;
    const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
    setEdges((e) => (e.top === top && e.bottom === bottom ? e : { top, bottom }));
  }, []);
  useEffect(() => {
    measure();
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [measure]);
  const fade = edges.top && edges.bottom ? FADE_BOTH : edges.top ? FADE_TOP : edges.bottom ? FADE_BOTTOM : "";
  return (
    <div ref={ref} onScroll={measure} className={`min-h-0 flex-1 overflow-y-auto px-4 py-3 rf-scrollbar ${fade}`}>
      <div>{children}</div>
    </div>
  );
}

type Props = {
  open: boolean;
  version: string;
  notes: string;
  onDismiss: () => void;
  /** Music mode and the video player keep a bar along the bottom edge the pill sits above. */
  raisePill: boolean;
  /** Tells the app the dialog is folded into its pill, so first-run screens no longer wait on it. */
  onFolded: (folded: boolean) => void;
};

/**
 * In-app release notes: one tile per area that jumps to it; the full list lives in System Center > Version.
 * A tile that navigates folds the dialog into a pill instead of closing it, so the rest can still be tried.
 */
export function WhatsNewDialog({ open, version, notes, onDismiss, raisePill, onFolded }: Props) {
  const content = useMemo(() => parseWhatsNew(notes), [notes]);
  const { headline, tiles, extras } = content;
  const christmas = version === CHRISTMAS_VERSION;
  // Held here so peeking at a preview and coming back does not wrap the present again.
  const [unwrapped, setUnwrapped] = useState(false);
  const unwrap = useCallback(() => setUnwrapped(true), []);
  const stageUnwrap = christmas && !unwrapped ? unwrap : undefined;
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const [direction, setDirection] = useState<SwapDirection>("forward");
  const gridRef = useRef<HTMLDivElement>(null);
  const gridHeight = useRef(0);
  const pillRef = useRef<HTMLDivElement>(null);
  const [foldTo, setFoldTo] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const folded = foldTo != null;
  useEffect(() => onFolded(folded), [folded, onFolded]);
  const measurePill = useCallback(() => {
    const r = pillRef.current?.getBoundingClientRect();
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height } : null;
  }, []);
  const fold = useCallback(() => {
    const to = measurePill();
    if (to) setFoldTo(to);
    else onDismiss();
  }, [measurePill, onDismiss]);
  // The card navigates first and the fold aims two frames later: the new mode moves the pill (raised above its bar),
  // and the clip must start out on that spot or it would swap in short of it.
  const go = (fn: () => void) => {
    closeOverlays();
    fn();
    requestAnimationFrame(() => requestAnimationFrame(fold));
  };
  // A mode swap moves the pill (raised above the player bar) after the fold began, and the new mode lays out
  // over several frames: keep aiming at the pill's real rect until the travel and the layout have settled.
  useEffect(() => {
    if (!folded) return;
    let raf = 0;
    const end = performance.now() + 1500;
    const aim = () => {
      const to = measurePill();
      setFoldTo((cur) => (to && cur && (Math.abs(to.x - cur.x) > 0.5 || Math.abs(to.y - cur.y) > 0.5 || Math.abs(to.w - cur.w) > 0.5) ? to : cur));
      if (performance.now() < end) raf = requestAnimationFrame(aim);
    };
    raf = requestAnimationFrame(aim);
    return () => cancelAnimationFrame(raf);
  }, [raisePill, folded, measurePill]);
  const openPreview = (key: string) => {
    gridHeight.current = gridRef.current?.offsetHeight ?? 0;
    setDirection("forward");
    setPreviewKey(key);
  };
  const closePreview = useCallback(() => {
    setDirection("back");
    setPreviewKey(null);
  }, []);

  useEffect(() => {
    if (!open) {
      setPreviewKey(null);
      setUnwrapped(false);
      setFoldTo(null);
    }
  }, [open]);

  // Escape steps back to the grid first, then folds; only the X, Got it and the pill's X close for good.
  // While folded it belongs to whatever the card opened.
  useEffect(() => {
    if (!open || folded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      if (previewKey == null) fold();
      else closePreview();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, folded, previewKey, closePreview, fold]);

  const previewTile = previewKey != null ? tiles.find((t) => t.key === previewKey) : undefined;
  const reel = useMemo(() => tiles.filter((t) => AREAS[t.key]?.clip), [tiles]);
  const switchPreview = (key: string) => {
    const from = reel.findIndex((t) => t.key === previewKey);
    const to = reel.findIndex((t) => t.key === key);
    setDirection(to < from ? "back" : "forward");
    setPreviewKey(key);
  };

  return (
    <>
    <WhatsNewPill
      open={open}
      shown={folded}
      version={version}
      raised={raisePill}
      pillRef={pillRef}
      onRestore={() => setFoldTo(null)}
      onDismiss={onDismiss}
    />
    <SettingsModalShell
      open={open}
      collapseTo={foldTo}
      foldFace={<WhatsNewFoldFace version={version} />}
      onClose={onDismiss}
      onBackdrop={fold}
      titleId="ruforge-whats-new-title"
      title={headline ?? (version ? `What's new in ${version}` : "What's New")}
      titleClassName="rf-settings-page-title text-[1.5rem] font-normal leading-tight"
      eyebrow={christmas ? `RuForge ${version}` : null}
      decor={christmas ? <WhatsNewSnow /> : undefined}
      bodyClassName="flex flex-col overflow-hidden !p-0"
      maxWidthClass="max-w-3xl"
      maxHeightClass="max-h-[min(90vh,860px)]"
      footerClassName="justify-between !px-6 !pb-4 !pt-1"
      footer={
        <>
          <span className="flex items-center gap-3 text-[13px] text-stone-400">
            <button
              type="button"
              data-tooltip="My RuForge > Version"
              onClick={() => go(() => useSystemCenterStore.getState().show("version"))}
              className="inline-flex items-center gap-1.5 transition-colors hover:text-stone-200"
            >
              {extras.length > 0 ? "More in the full notes" : "Full release notes"}
              <ArrowUpRight size={12} strokeWidth={2.25} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => void openDiscordInvite().catch(() => undefined)}
              className="group inline-flex items-center gap-1.5 transition-colors hover:text-stone-200"
            >
              <BrandIcon name="discord" size={13} className="text-[#5865F2] transition-[filter] group-hover:brightness-125" />
              Join the Discord
            </button>
          </span>
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-[var(--radius-input)] bg-[color:var(--accent)] px-4 py-2 text-[13px] font-bold text-[color:var(--rf-on-accent)] transition-[filter,transform] hover:brightness-105 active:scale-[0.98]"
          >
            Got it
          </button>
        </>
      }
    >
      <FadeScroll>
        <PageSwap swapKey={previewTile ? `preview-${previewTile.key}` : "grid"} direction={direction}>
        {previewTile ? (
          <WhatsNewPreview
            tile={previewTile}
            area={AREAS[previewTile.key] ?? FALLBACK_AREA}
            reel={reel}
            onSwitch={switchPreview}
            onBack={closePreview}
            onGo={go}
            minHeight={gridHeight.current}
          />
        ) : christmas ? (
          // Achievements is the whole gift; everything else waits in one line so the present is not buried in tiles.
          <div ref={gridRef} className="flex flex-col">
            <AchievementsBanner onOpen={() => go(() => openAchievementCard())} onUnwrap={stageUnwrap} />
            {extras.map((line) => (
              <p key={line} className="mt-3 px-1 text-[12px] leading-relaxed text-stone-500">
                {line}
              </p>
            ))}
          </div>
        ) : tiles.length > 0 ? (
          <div ref={gridRef} className="flex flex-col">
            <TileGrid tiles={tiles} onGo={go} onPreview={openPreview} />
          </div>
        ) : notes.trim() ? (
          <UpdaterReleaseNotesMarkdown markdown={notes.trim()} className="px-2 text-[12px] leading-relaxed text-stone-400" />
        ) : (
          <p className="px-2 text-[12px] leading-relaxed text-stone-500">
            RuForge is up to date. Full release notes has everything in this release.
          </p>
        )}
        </PageSwap>
      </FadeScroll>
    </SettingsModalShell>
    </>
  );
}
