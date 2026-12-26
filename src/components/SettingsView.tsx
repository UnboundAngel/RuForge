import React, { useState, useRef, useEffect, useLayoutEffect } from "react";
import {
  animate,
  motion,
  AnimatePresence,
  useMotionValue,
  useTransform,
  useReducedMotion,
} from "motion/react";
import { Bug, Download, Keyboard, Paintbrush, Play, SlidersHorizontal, Wrench } from "@/components/icons/blade/icons";
import type { SettingsTab } from "../store/types";
import { useRuforgeStore } from "../store/ruforgeStore";
import { SettingsSearchRootContext } from "./settings/settingsChrome";
import { ShortcutsTab } from "./settings/ShortcutsTab";
import { DebuggingTab } from "./settings/debugging/DebuggingTab";
import { GeneralTab } from "./settings/tabs/GeneralTab";
import { DownloadsTab } from "./settings/tabs/DownloadsTab";
import { PlaybackTab } from "./settings/tabs/PlaybackTab";
import { AppearanceTab } from "./settings/tabs/AppearanceTab";
import { AdvancedTab } from "./settings/tabs/AdvancedTab";
import { stopHotkeyRecording } from "./settings/hotkeyRecorder";
import { OVERLAY_Z_CLASS } from "../lib/overlayZIndex";
import { exitTransition, motionDuration, overlayFadeTransition, overlayPanelTransition } from "../lib/overlayMotion";
import { PageSwap } from "./motion/PageSwap";
import { SettingsHeader, type SettingsNavGroup } from "./settings/SettingsHeader";
import "@/styles/settings-dialog.css";

const SETTINGS_NAV_GROUPS: readonly SettingsNavGroup[] = [
  {
    label: "Preferences",
    items: [
      { id: "general", label: "General", icon: SlidersHorizontal },
      { id: "appearance", label: "Appearance", icon: Paintbrush },
      { id: "shortcuts", label: "Shortcuts", icon: Keyboard },
    ],
  },
  {
    label: "Library",
    items: [
      { id: "downloads", label: "Downloads", icon: Download },
      { id: "playback", label: "Playback", icon: Play },
    ],
  },
  {
    label: "System",
    items: [
      { id: "advanced", label: "Advanced", icon: Wrench },
      { id: "debugging", label: "Debugging", icon: Bug },
    ],
  },
];

const SETTINGS_TABS: readonly [SettingsTab, React.FC][] = [
  ["general", GeneralTab],
  ["downloads", DownloadsTab],
  ["playback", PlaybackTab],
  ["appearance", AppearanceTab],
  ["shortcuts", ShortcutsTab],
  ["advanced", AdvancedTab],
  ["debugging", DebuggingTab],
];

export const SettingsView: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const activeTab = useRuforgeStore((s) => s.settingsTab);
  const setSettingsTab = useRuforgeStore((s) => s.setSettingsTab);
  const showDebugging = useRuforgeStore((s) => s.settings.showDebuggingSettings);
  const [searchQuery, setSearchQuery] = useState("");
  const [headerCompact, setHeaderCompact] = useState(false);
  const reduceMotion = useReducedMotion();
  const [settingsDismissReady, setSettingsDismissReady] = useState(false);
  const [searchExpanded, setSearchExpanded] = useState(false);
  const titleBlockHeight = useMotionValue(0);
  const titleBlockOpacity = useTransform(titleBlockHeight, [0, 32], [0, 1]);
  const titleHeightPrimedRef = useRef(false);
  const titleHeightAnimRef = useRef<ReturnType<typeof animate> | null>(null);
  const headerCompactRef = useRef(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const settingsScrollRef = useRef<HTMLDivElement>(null);
  const titleInnerRef = useRef<HTMLDivElement>(null);
  const isSearching = searchQuery.trim().length > 0;
  const showSearchField = !headerCompact || searchExpanded || isSearching;

  useEffect(() => {
    if (!open) {
      setSearchQuery("");
      setSettingsDismissReady(false);
      headerCompactRef.current = false;
      setHeaderCompact(false);
      setSearchExpanded(false);
      titleHeightPrimedRef.current = false;
      titleHeightAnimRef.current?.stop();
      titleHeightAnimRef.current = null;
      return;
    }
    if (!showSearchField) return;
    const id = window.setTimeout(() => searchInputRef.current?.focus(), 40);
    return () => window.clearTimeout(id);
  }, [open, showSearchField]);

  useLayoutEffect(() => {
    if (!open) return;
    const root = settingsScrollRef.current;
    if (root) root.scrollTop = 0;
    headerCompactRef.current = false;
    setHeaderCompact(false);
    setSearchExpanded(false);
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const inner = titleInnerRef.current;
    if (!inner) return;

    const target = headerCompact ? 0 : Math.max(inner.scrollHeight, 1);
    if (!titleHeightPrimedRef.current) {
      titleHeightAnimRef.current?.stop();
      titleHeightAnimRef.current = null;
      titleBlockHeight.jump(target);
      titleHeightPrimedRef.current = true;
      return;
    }
    if (Math.abs(titleBlockHeight.get() - target) < 0.5) return;
    titleHeightAnimRef.current?.stop();
    titleHeightAnimRef.current = animate(titleBlockHeight, target, reduceMotion
      ? { duration: 0 }
      : { duration: 0.2, ease: [0.22, 1, 0.36, 1] });
  }, [open, headerCompact, titleBlockHeight, isSearching]);

  const syncHeaderCompactFromScroll = (el: HTMLElement) => {
    // Hysteresis: compact past 40px only with spare room (a taller scroll area must not clamp scrollTop and bounce back); leave near the top.
    const next = headerCompactRef.current
      ? el.scrollTop > 12
      : el.scrollTop > 40 && el.scrollHeight - el.clientHeight > 120;
    if (headerCompactRef.current === next) return;
    headerCompactRef.current = next;
    setHeaderCompact(next);
    if (!next) setSearchExpanded(false);
  };

  useEffect(() => {
    if (!open || activeTab !== "shortcuts") stopHotkeyRecording();
  }, [open, activeTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (searchQuery.trim()) {
          setSearchQuery("");
          return;
        }
        if (searchExpanded) {
          setSearchExpanded(false);
          return;
        }
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, searchQuery, searchExpanded]);

  const navGroups = SETTINGS_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => item.id !== "debugging" || showDebugging),
  })).filter((group) => group.items.length > 0);

  const selectSettingsTab = (tab: SettingsTab) => {
    setSearchQuery("");
    setSearchExpanded(false);
    if (tab === activeTab && !isSearching) return;
    setSettingsTab(tab);
    const el = settingsScrollRef.current;
    if (el) el.scrollTop = 0;
    headerCompactRef.current = false;
    setHeaderCompact(false);
  };

  return (
    <AnimatePresence>
    {open ? (
    <motion.div
      key="settings-overlay"
      className={`fixed inset-0 ${OVERLAY_Z_CLASS.settings} flex items-center justify-center bg-black/65 p-4 sm:p-6`}
      role="presentation"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: exitTransition(reduceMotion, overlayFadeTransition) }}
      transition={motionDuration(reduceMotion, overlayFadeTransition)}
      onAnimationComplete={() => setSettingsDismissReady(true)}
    >
      <button
        type="button"
        className={`absolute inset-0 cursor-default ${settingsDismissReady ? "" : "pointer-events-none"}`}
        aria-label="Close settings"
        onClick={onClose}
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rf-settings-dialog-title"
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98, transition: exitTransition(reduceMotion, overlayPanelTransition) }}
        transition={motionDuration(reduceMotion, overlayPanelTransition)}
        className="rf-settings-dialog relative flex w-full max-w-[56rem] flex-col overflow-hidden rounded-[24px] bg-[color:var(--rf-set-rim)] shadow-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        <SettingsSearchRootContext.Provider value={searchQuery}>
          <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[18px] bg-[color:var(--rf-set-well)]">
            <SettingsHeader
              titleInnerRef={titleInnerRef}
              searchInputRef={searchInputRef}
              titleBlockHeight={titleBlockHeight}
              titleBlockOpacity={titleBlockOpacity}
              compact={headerCompact}
              searchExpanded={searchExpanded}
              searchQuery={searchQuery}
              isSearching={isSearching}
              navGroups={navGroups}
              activeTab={activeTab}
              reduceMotion={reduceMotion}
              onQueryChange={setSearchQuery}
              onToggleSearch={() => setSearchExpanded((v) => !v)}
              onSearchBlur={() => {
                if (!searchQuery.trim()) setSearchExpanded(false);
              }}
              onSelectTab={selectSettingsTab}
              onClose={onClose}
            />
            <div
              ref={settingsScrollRef}
              onScroll={(e) => syncHeaderCompactFromScroll(e.currentTarget)}
              className="rf-settings-shell min-h-0 flex-1 overflow-y-auto rf-scrollbar px-5 pb-6 pt-1 sm:px-7"
            >
              {isSearching ? (
                <p className="mb-5 text-sm text-stone-500">
                  Results for &ldquo;{searchQuery.trim()}&rdquo;
                </p>
              ) : null}
              <PageSwap swapKey={isSearching ? "search" : activeTab}>
                {SETTINGS_TABS.map(([tab, Tab]) =>
                  isSearching || activeTab === tab ? <Tab key={tab} /> : null,
                )}
              </PageSwap>
            </div>
          </div>
        </SettingsSearchRootContext.Provider>
      </motion.div>
    </motion.div>
    ) : null}
    </AnimatePresence>
  );
};
