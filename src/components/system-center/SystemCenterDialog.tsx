import { useEffect, useRef, useState, type ComponentType } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { HardDrive, HeartPulse, House, LifeBuoy, Tag, type IconType } from "@/components/icons/blade/icons";
import { cn } from "@/lib/utils";
import { OVERLAY_Z_CLASS } from "@/lib/overlayZIndex";
import {
  exitTransition,
  motionDuration,
  overlayFadeTransition,
  overlayPanelTransition,
} from "@/lib/overlayMotion";
import { PageSwap } from "@/components/motion/PageSwap";
import { SettingsCloseButton } from "@/components/settings/SettingsButton";
import {
  useSystemCenterStore,
  type SystemCenterTab,
} from "./systemCenterStore";
import { MyRuForgeTab } from "./MyRuForgeTab";
import { VersionTab } from "./VersionTab";
import { HealthTab } from "./HealthTab";
import { StorageTab } from "./StorageTab";
import { RecoveryTab } from "./RecoveryTab";
import { LogoFlight } from "./LogoFlight";

const TABS: { id: SystemCenterTab; label: string; icon: IconType }[] = [
  { id: "home", label: "About", icon: House },
  { id: "version", label: "Version", icon: Tag },
  { id: "health", label: "Health", icon: HeartPulse },
  { id: "storage", label: "Storage", icon: HardDrive },
  { id: "recovery", label: "Recovery", icon: LifeBuoy },
];

const TAB_BODY: Record<SystemCenterTab, ComponentType> = {
  home: MyRuForgeTab,
  version: VersionTab,
  health: HealthTab,
  storage: StorageTab,
  recovery: RecoveryTab,
};

/** A confirm or menu opened from inside owns Esc; closing the whole center under it would drop the user's place. */
function somethingAboveOwnsEscape(): boolean {
  return (
    document.querySelector('[aria-modal="true"]:not([data-system-center])') !=
      null || document.querySelector("[data-music-menu-panel]") != null
  );
}

function TabBar({ scrolled }: { scrolled: boolean }) {
  const tab = useSystemCenterStore((s) => s.tab);
  const setTab = useSystemCenterStore((s) => s.setTab);
  return (
    <nav
      role="tablist"
      aria-label="My RuForge sections"
      className="relative z-10 flex shrink-0 gap-1 px-5"
    >
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-x-0 top-full h-3 bg-gradient-to-b from-black/35 to-transparent transition-opacity duration-200",
          scrolled ? "opacity-100" : "opacity-0",
        )}
      />
      {TABS.map(({ id, label, icon: Icon }) => {
        const active = id === tab;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setTab(id)}
            className={cn(
              "relative flex items-center gap-2 px-3 pb-3 pt-2 text-[12.5px] font-medium transition-colors duration-150",
              active ? "text-stone-100" : "text-stone-500 hover:text-stone-300",
            )}
          >
            <Icon size={15} aria-hidden />
            {label}
            <span
              aria-hidden
              className={cn(
                "absolute inset-x-3 bottom-0 h-0.5 origin-center rounded-full bg-[color:var(--accent)] transition-[transform,opacity] duration-200",
                active ? "scale-x-100 opacity-100" : "scale-x-0 opacity-0",
              )}
            />
          </button>
        );
      })}
    </nav>
  );
}

function Panel({ onClose }: { onClose: () => void }) {
  const tab = useSystemCenterStore((s) => s.tab);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const Body = TAB_BODY[tab];

  return (
    <div className="rf-dialog-well flex min-h-0 flex-1 flex-col overflow-hidden">
      <header className="flex shrink-0 items-center gap-4 px-6 pb-4 pt-6">
        <h2
          id="rf-system-center-title"
          className="min-w-0 flex-1 font-display text-xl font-semibold tracking-tight text-stone-100"
        >
          My RuForge
        </h2>
        <SettingsCloseButton onClick={onClose} className="shrink-0" />
      </header>
      <TabBar scrolled={scrolled} />
      <div
        ref={bodyRef}
        className="min-h-0 flex-1 overflow-y-auto px-6 pb-6 pt-5 rf-scrollbar"
        onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 2)}
      >
        <PageSwap
          swapKey={tab}
          onEnter={() => {
            bodyRef.current?.scrollTo({ top: 0 });
            setScrolled(false);
          }}
        >
          <Body />
        </PageSwap>
      </div>
    </div>
  );
}

export function SystemCenterDialog() {
  const open = useSystemCenterStore((s) => s.open);
  const hide = useSystemCenterStore((s) => s.hide);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key !== "Escape" ||
        e.defaultPrevented ||
        somethingAboveOwnsEscape()
      )
        return;
      e.preventDefault();
      hide();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, hide]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <>
      <LogoFlight />
      <AnimatePresence>
        {open ? (
          <motion.div
            key="system-center"
            role="presentation"
            className={`fixed inset-0 ${OVERLAY_Z_CLASS.settings} flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm sm:p-6`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: exitTransition(reduce, overlayFadeTransition) }}
            transition={motionDuration(reduce, overlayFadeTransition)}
            onClick={hide}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="rf-system-center-title"
              data-system-center
              className="rf-dialog-rim relative flex h-[min(86vh,760px)] w-full max-w-3xl flex-col overflow-hidden shadow-dialog"
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98, transition: exitTransition(reduce, overlayPanelTransition) }}
              transition={motionDuration(reduce, overlayPanelTransition)}
            >
              <Panel onClose={hide} />
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>,
    document.body,
  );
}
