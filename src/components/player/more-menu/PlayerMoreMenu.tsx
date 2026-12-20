import { useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { PageSwap, type SwapDirection } from "@/components/motion/PageSwap";
import { MusicMenuPanel, useMusicMenuEscape, useMusicMenuOutsideDismiss } from "@/components/music/musicMenuUi";
import { exitTransition, motionDuration, overlayPanelTransition } from "@/lib/overlayMotion";
import { eqSettingsLabel } from "@/playback/equalizer/eqPresets";
import { eqProfileFor, type EqProfileId } from "@/playback/equalizer/eqProfiles";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { PlayerEqGenresPage, PlayerEqPage } from "./PlayerEqPage";
import {
  PlayerMenuMainPage,
  PlayerMenuMorePage,
  PlayerMenuSubtitlesPage,
  PlayerMenuTranscriptPage,
  type PlayerMenuActions,
  type PlayerMenuPage,
  type PageProps,
} from "./playerMenuPages";

const PARENT: Record<PlayerMenuPage, PlayerMenuPage> = {
  main: "main",
  subtitles: "main",
  equalizer: "main",
  more: "main",
  genres: "equalizer",
  transcript: "more",
};

type Nav = { page: PlayerMenuPage; dir: SwapDirection };
const TOP: Nav = { page: "main", dir: "forward" };

function MenuPage({ page, p, profile, eqValue }: { page: PlayerMenuPage; p: PageProps; profile: EqProfileId; eqValue: string }) {
  switch (page) {
    case "subtitles":
      return <PlayerMenuSubtitlesPage {...p} />;
    case "equalizer":
      return <PlayerEqPage profile={profile} onBack={p.back} onGenres={() => p.go("genres")} onClose={p.close} />;
    case "genres":
      return <PlayerEqGenresPage profile={profile} onBack={p.back} />;
    case "more":
      return <PlayerMenuMorePage {...p} />;
    case "transcript":
      return <PlayerMenuTranscriptPage {...p} />;
    default:
      return <PlayerMenuMainPage {...p} eqValue={eqValue} />;
  }
}

/**
 * The video player's More controls. Renders in place rather than portaled: the player goes
 * fullscreen on its own element, and anything portaled to the body would vanish behind it. For the
 * same reason submenus open as pages inside the panel instead of side flyouts.
 */
export function PlayerMoreMenu({
  open,
  onClose,
  trigger,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  trigger: ReactNode;
  actions: PlayerMenuActions;
}) {
  const reduce = useReducedMotion();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [nav, setNav] = useState<Nav>(TOP);
  // Every open starts at the top page; reset while rendering so the old page never flashes.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setNav(TOP);
  }

  useMusicMenuEscape(open, onClose);
  useMusicMenuOutsideDismiss(open, wrapRef, onClose);

  const profile = eqProfileFor(actions.file.path, "default");
  const eq = useRuforgeStore((s) => s.settings.equalizerProfiles[profile]);
  const pageProps: PageProps = {
    a: actions,
    go: (page) => setNav({ page, dir: "forward" }),
    back: () => setNav((n) => ({ page: PARENT[n.page], dir: "back" })),
    close: onClose,
  };

  return (
    <div ref={wrapRef} className="relative">
      {trigger}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: motionDuration(reduce, overlayPanelTransition) }}
            exit={{ opacity: 0, y: 8, scale: 0.98, transition: exitTransition(reduce, overlayPanelTransition) }}
            className="absolute bottom-full right-0 z-[110] mb-2 w-[240px] origin-bottom-right"
          >
            <MusicMenuPanel theme="library" role="menu" aria-label="More controls" className="max-h-[min(30rem,calc(100vh-7rem))]">
              <PageSwap swapKey={nav.page} direction={nav.dir}>
                <MenuPage page={nav.page} p={pageProps} profile={profile} eqValue={eq.enabled ? eqSettingsLabel(eq) : "Off"} />
              </PageSwap>
            </MusicMenuPanel>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
