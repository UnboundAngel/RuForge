import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { parseWhatsNew } from "@/lib/whatsNew";
import { BrandIcon } from "../icons/BrandIcon";
import { PageSwap, type SwapDirection } from "../motion/PageSwap";
import { SettingsModalShell } from "../settings/SettingsModalShell";
import { UpdaterReleaseNotesMarkdown } from "../UpdaterLayers";
import { AREAS, FALLBACK_AREA } from "./areas";
import { BESIDE_STAGE, FeatureList, LeadFeature, splitLead } from "./WhatsNewFeatures";
import { WhatsNewPreview } from "./WhatsNewPreview";
import { openAchievementCard } from "../achievements/openAchievements";
import { AchievementsBanner } from "./AchievementsBanner";
import { AchievementsStage } from "./WhatsNewSneakPeek";
import { WhatsNewSnow } from "./WhatsNewSnow";

// The Christmas special dresses up its own notes only; later releases open plain.
const CHRISTMAS_VERSION = "0.11.1";

// Redirect on ruforge.app so the invite can change without an app update.
const DISCORD_PAGE = "https://ruforge.app/discord";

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
  onOpenChangelog: () => void;
};

/** In-app release notes: one tile per area that jumps to it, fixes folded into one line. */
export function WhatsNewDialog({ open, version, notes, onDismiss, onOpenChangelog }: Props) {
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
  const go = (fn: () => void) => {
    onDismiss();
    fn();
  };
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
    }
  }, [open]);

  // Escape steps back to the grid first; the dialog itself closes through its backdrop, X and Got it.
  useEffect(() => {
    if (!open || previewKey == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      closePreview();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, previewKey, closePreview]);

  const previewTile = previewKey != null ? tiles.find((t) => t.key === previewKey) : undefined;
  const { lead, rest } = useMemo(() => splitLead(tiles), [tiles]);
  const reel = useMemo(() => tiles.filter((t) => AREAS[t.key]?.clip), [tiles]);
  const switchPreview = (key: string) => {
    const from = reel.findIndex((t) => t.key === previewKey);
    const to = reel.findIndex((t) => t.key === key);
    setDirection(to < from ? "back" : "forward");
    setPreviewKey(key);
  };

  return (
    <SettingsModalShell
      open={open}
      onClose={onDismiss}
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
          <span className="flex items-center gap-3 text-[12px] text-stone-500">
            <button
              type="button"
              onClick={onOpenChangelog}
              className="inline-flex items-center gap-1.5 transition-colors hover:text-stone-200"
            >
              {extras.length > 0 ? "More in the changelog" : "Full changelog"}
              <ExternalLink size={11} strokeWidth={2.25} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => void openUrl(DISCORD_PAGE)}
              className="group inline-flex items-center gap-1.5 transition-colors hover:text-stone-200"
            >
              <BrandIcon name="discord" size={13} className="text-[#5865F2] transition-[filter] group-hover:brightness-125" />
              Join the Discord
            </button>
          </span>
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-[var(--radius-input)] bg-[color:var(--accent)] px-4 py-1.5 text-[11px] font-bold text-[color:var(--rf-on-accent)] transition-[filter,transform] hover:brightness-105 active:scale-[0.98]"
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
            {lead ? (
              <>
                <div className="flex flex-col gap-3 sm:h-[252px] sm:flex-row">
                  <LeadFeature tile={lead} onPreview={openPreview} />
                  <AchievementsStage />
                </div>
                {rest.length > 0 ? (
                  <>
                    <p className="mb-2.5 mt-5 text-[10px] font-bold uppercase tracking-[0.16em] text-stone-500">Also new</p>
                    <FeatureList tiles={rest} onGo={go} onPreview={openPreview} />
                  </>
                ) : null}
              </>
            ) : (
              <>
                <div className="flex flex-col gap-3 sm:min-h-[252px] sm:flex-row">
                  <div className="min-w-0 flex-1">
                    <FeatureList tiles={rest.slice(0, BESIDE_STAGE)} onGo={go} onPreview={openPreview} beside />
                  </div>
                  <div className="flex">
                    <AchievementsStage />
                  </div>
                </div>
                {rest.length > BESIDE_STAGE ? (
                  <div className="mt-3">
                    <FeatureList tiles={rest.slice(BESIDE_STAGE)} onGo={go} onPreview={openPreview} />
                  </div>
                ) : null}
              </>
            )}
          </div>
        ) : notes.trim() ? (
          <UpdaterReleaseNotesMarkdown markdown={notes.trim()} className="px-2 text-[12px] leading-relaxed text-stone-400" />
        ) : (
          <p className="px-2 text-[12px] leading-relaxed text-stone-500">
            RuForge is up to date. See the full changelog for everything in this release.
          </p>
        )}
        </PageSwap>
      </FadeScroll>
    </SettingsModalShell>
  );
}
