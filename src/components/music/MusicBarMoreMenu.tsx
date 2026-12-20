import { useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Icon } from "@iconify/react";
import { Ellipsis, SlidersVertical } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { eqSettingsLabel } from "@/playback/equalizer/eqPresets";
import { EqQuickPopover } from "@/components/settings/equalizer/EqQuickPopover";
import { CrossfadeQuickPopover } from "./crossfade/CrossfadeQuickPopover";
import { SpeedQuickPopover } from "./speed/SpeedQuickPopover";
import { dismissMusicMenuPointer, MUSIC_MENU_WIDTH, MusicMenuPanel, MusicMenuRow, MusicMenuSection, MusicMenuSubmenuRow, useMusicMenuEscape, useMusicMenuOutsideDismiss } from "./musicMenuUi";
import { MUSIC_MENU_ICON_SIZE, MUSIC_MENU_TONES } from "./musicMenuTokens";

type QuickId = "speed" | "crossfade" | "eq";

const QUICK_ROWS: { id: QuickId; label: string; icon: ReactNode }[] = [
  { id: "speed", label: "Playback speed", icon: <Icon icon="tabler:gauge" width={MUSIC_MENU_ICON_SIZE} /> },
  { id: "crossfade", label: "Crossfade", icon: <Icon icon="tabler:arrows-exchange" width={MUSIC_MENU_ICON_SIZE} /> },
  { id: "eq", label: "Equalizer", icon: <SlidersVertical size={MUSIC_MENU_ICON_SIZE} strokeWidth={2.25} /> },
];

type Props = {
  className: string;
  hasChapters: boolean;
  playbackSpeed: number;
  crossfadeSec: number;
  duration: number;
  onJumpPrevChapter: () => void;
  onJumpNextChapter: () => void;
  onSetPlaybackSpeed: (speed: number) => void;
  onSetCrossfadeSec: (sec: number) => void;
};

/** The player bar's ⋯ button: chapters, speed, and the crossfade and equalizer popovers. */
export function MusicBarMoreMenu({
  className,
  hasChapters,
  playbackSpeed,
  crossfadeSec,
  duration,
  onJumpPrevChapter,
  onJumpNextChapter,
  onSetPlaybackSpeed,
  onSetCrossfadeSec,
}: Props) {
  const eq = useRuforgeStore((s) => s.settings.equalizerProfiles.music);
  const [open, setOpen] = useState(false);
  const [quick, setQuick] = useState<QuickId | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);
  const closeQuick = () => setQuick(null);
  const openQuick = (id: QuickId) => {
    close();
    setQuick(id);
  };

  useMusicMenuEscape(open, close);
  useMusicMenuOutsideDismiss(open, wrapRef, close);

  const values: Record<QuickId, string> = {
    speed: `${playbackSpeed}×`,
    crossfade: crossfadeSec <= 0 ? "Off" : `${crossfadeSec}s`,
    eq: eq.enabled ? eqSettingsLabel(eq) : "Off",
  };

  return (
    <div ref={wrapRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        // With a popover up, the button closes it rather than stacking the menu over it.
        onClick={() => (quick ? closeQuick() : setOpen((s) => !s))}
        className={cn(className, (open || quick) && "[&>*]:opacity-100")}
        style={{ color: "var(--music-text-primary)" }}
        aria-label="More controls"
      >
        <Ellipsis size={16} />
      </button>
      <EqQuickPopover open={quick === "eq"} onClose={closeQuick} anchorRef={triggerRef} />
      <SpeedQuickPopover
        open={quick === "speed"}
        onClose={closeQuick}
        anchorRef={triggerRef}
        speed={playbackSpeed}
        onSetSpeed={onSetPlaybackSpeed}
      />
      <CrossfadeQuickPopover
        open={quick === "crossfade"}
        onClose={closeQuick}
        anchorRef={triggerRef}
        crossfadeSec={crossfadeSec}
        onSetCrossfadeSec={onSetCrossfadeSec}
        duration={duration}
      />
      <AnimatePresence>
        {open && (
          <>
            <div
              className="fixed inset-0 z-40"
              aria-hidden
              onMouseDown={(e) => {
                dismissMusicMenuPointer(e);
                close();
              }}
            />
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.96 }}
              transition={{ duration: 0.1, ease: "easeOut" }}
              className="absolute bottom-full mb-2 right-0 z-50"
              style={{ width: MUSIC_MENU_WIDTH }}
            >
              <MusicMenuPanel>
                {hasChapters && (
                  <MusicMenuSection label="Chapters" tone={MUSIC_MENU_TONES.transport}>
                    <MusicMenuRow
                      tone={MUSIC_MENU_TONES.transport}
                      label="Previous chapter"
                      icon={<Icon icon="tabler:chevron-left-pipe" width={MUSIC_MENU_ICON_SIZE} />}
                      onClick={() => { onJumpPrevChapter(); close(); }}
                    />
                    <MusicMenuRow
                      tone={MUSIC_MENU_TONES.transport}
                      label="Next chapter"
                      icon={<Icon icon="tabler:chevron-right-pipe" width={MUSIC_MENU_ICON_SIZE} />}
                      onClick={() => { onJumpNextChapter(); close(); }}
                    />
                  </MusicMenuSection>
                )}
                <MusicMenuSection label="Playback" tone={MUSIC_MENU_TONES.playback}>
                  {QUICK_ROWS.map((row) => (
                    <MusicMenuSubmenuRow
                      key={row.id}
                      tone={MUSIC_MENU_TONES.playback}
                      label={row.label}
                      value={values[row.id]}
                      icon={row.icon}
                      onClick={() => openQuick(row.id)}
                    />
                  ))}
                </MusicMenuSection>
              </MusicMenuPanel>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
