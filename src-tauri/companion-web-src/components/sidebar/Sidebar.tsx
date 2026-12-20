import { useState, type ReactNode } from "react";
import { RecentsDrawer, type RecentsPlayer } from "./RecentsDrawer";
import type { StackPage } from "../../library";
import { pcName } from "./pcName";
import { m, useTransform } from "motion/react";
import { openIntro, type IntroId } from "../../intro";
import type { SideMenu } from "../../motion/sideMenu";
import type { CompanionItem } from "../../types";
import { formatBytes } from "../../storage";
import { ChevronRight, CircleHelp, Moon, SquarePlus, WifiOff } from "../icons";
import { LazyThumb } from "../LazyThumb";
import { usePing, useStorage, type Storage } from "./drawerData";
import type { SleepTimer } from "./sleepTimer";
import "./sidebar.css";

// Spotify dims the page to about this under its open drawer.
const PAGE_DIM = 0.7;
const SNAPSHOT_ROWS = 3;

const STANDALONE =
  (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia("(display-mode: standalone)").matches;

type DrawerCounts = { songs: number; albums: number; videos: number; saved: number };

type Props = {
  menu: SideMenu;
  /** Offline by choice: the PC may be up, but only what's saved plays. */
  offline: boolean;
  onOffline: (on: boolean) => void;
  counts: DrawerCounts;
  recent: CompanionItem[];
  sleep: SleepTimer;
  onOpen: (page: StackPage) => void;
  /** Lets the history sheet play rows; without it the rows are inert. */
  player?: RecentsPlayer;
};

const NO_PLAYER: RecentsPlayer = { activeId: null, playsHere: () => false, onPlay: () => {} };

function statusLine(offline: boolean, ping: number | null): string {
  if (offline) return "Offline, playing what is saved";
  return ping === null ? "Connected" : `Connected, ${ping} ms`;
}

type Go = (page: StackPage) => void;

function PcCard({ offline, counts, open, go }: { offline: boolean; counts: DrawerCounts; open: boolean; go: Go }) {
  const ping = usePing(open, !offline);
  const stats: { n: number; label: string; page: StackPage }[] = [
    { n: counts.songs, label: "songs", page: "songs" },
    { n: counts.albums, label: "albums", page: "albums" },
    { n: counts.videos, label: "videos", page: "videos" },
    { n: counts.saved, label: "saved", page: "saved" },
  ];
  return (
    <section className="ph-side-card ph-side-pc">
      <button type="button" className="ph-side-profile ph-side-press" onClick={() => go("pc")}>
        <img className="ph-side-avatar" src="/apple-touch-icon.png" alt="" draggable={false} />
        <span className="ph-side-who">
          <span className="ph-side-name">{pcName()}</span>
          <span className="ph-side-status" data-live={offline ? undefined : ""}>
            {statusLine(offline, ping)}
          </span>
        </span>
        <ChevronRight size={18} strokeWidth={2} className="ph-side-chev" />
      </button>
      <div className="ph-side-stats">
        {stats.map((s) => (
          <button key={s.label} type="button" className="ph-side-stat ph-side-press" onClick={() => go(s.page)}>
            <span className="ph-side-stat-n">{s.n.toLocaleString()}</span>
            <span className="ph-side-stat-l">{s.label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

type TileProps = { on: boolean; icon: ReactNode; label: string; value: string; onClick: () => void; help?: () => void };

function Tile({ on, icon, label, value, onClick, help }: TileProps) {
  return (
    <div className="ph-side-tilewrap">
      <button type="button" className="ph-side-tile" aria-pressed={on} onClick={onClick}>
        <span className="ph-side-tile-icon">{icon}</span>
        <span className="ph-side-tile-text">
          <span className="ph-side-tile-label">{label}</span>
          <span className="ph-side-tile-value">{value}</span>
        </span>
      </button>
      {help ? <HelpButton label={`About ${label.toLowerCase()}`} onClick={help} /> : null}
    </div>
  );
}

function HelpButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="ph-side-help" aria-label={label} onClick={onClick}>
      <CircleHelp size={18} strokeWidth={1.75} />
    </button>
  );
}

function StorageBar({ storage, onOpen, onHelp }: { storage: Storage | null; onOpen: () => void; onHelp: () => void }) {
  const share = storage && storage.capBytes > 0 ? Math.min(1, storage.usedBytes / storage.capBytes) : 0;
  return (
    <div className="ph-side-tilewrap">
      <button type="button" className="ph-side-card ph-side-press ph-side-storage" onClick={onOpen}>
        <span className="ph-side-card-head">
          <span className="ph-side-card-title">Saved on this phone</span>
          <span className="ph-side-card-meta">{storage ? `${formatBytes(storage.usedBytes)} of ${formatBytes(storage.capBytes)}` : ""}</span>
        </span>
        <span className="ph-side-bar" aria-hidden>
          <span className="ph-side-bar-fill" style={{ transform: `scaleX(${share})` }} />
        </span>
      </button>
      <HelpButton label="About saving to this phone" onClick={onHelp} />
    </div>
  );
}

function Recents({ recent, onOpen }: { recent: CompanionItem[]; onOpen: () => void }) {
  return (
    <section className="ph-side-card ph-side-snap">
      <button type="button" className="ph-side-card-head ph-side-press" onClick={onOpen}>
        <span className="ph-side-card-title">Recently played</span>
        <ChevronRight size={18} strokeWidth={2} className="ph-side-chev" />
      </button>
      {recent.length > 0 ? (
        <ul className="ph-side-recents">
          {recent.slice(0, SNAPSHOT_ROWS).map((i) => (
            <li key={i.id}>
              <button type="button" className="ph-side-recent ph-side-press" onClick={onOpen}>
                <LazyThumb id={i.id} hasThumb={i.hasThumb} thumbV={i.thumbV} className="ph-side-cover" />
                <span className="ph-side-recent-text">
                  <span className="ph-side-recent-title">{i.title}</span>
                  <span className="ph-side-recent-sub">{i.artist ?? ""}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <span className="ph-side-snap-last">dang.. nothing played yet, pick something on Home</span>
      )}
    </section>
  );
}

/**
 * Spotify left drawer, made denser: the paired PC with its live state and library size, quick toggles,
 * storage and what was played last. Every box opens its own page; the question marks open the tutorials.
 */
export function Sidebar({ menu, offline, onOffline, counts, recent, sleep, onOpen, player = NO_PLAYER }: Props) {
  const [recentsOpen, setRecentsOpen] = useState(false);
  const panelX = useTransform(menu.x, (v) => v - menu.width);
  const dim = useTransform(menu.x, [0, menu.width], [0, PAGE_DIM]);
  const storage = useStorage(menu.open);
  const go: Go = (page) => {
    menu.hide();
    onOpen(page);
  };
  const help = (id: IntroId) => () => {
    menu.hide();
    openIntro(id);
  };

  return (
    <>
      <m.div
        className="ph-side-scrim"
        style={{ x: menu.x, opacity: dim }}
        data-open={menu.open ? "" : undefined}
        aria-hidden
        onClick={menu.tapClose}
        {...menu.closeDrag}
      />
      <m.nav
        className="ph-side"
        style={{ x: panelX, width: menu.width }}
        aria-label="Menu"
        aria-hidden={!menu.open}
        inert={!menu.open}
        {...menu.closeDrag}
      >
        <PcCard offline={offline} counts={counts} open={menu.open} go={go} />
        <div className="ph-side-tiles">
          <Tile
            on={offline}
            icon={<WifiOff size={22} strokeWidth={1.75} />}
            label="Offline mode"
            value={offline ? "On" : "Off"}
            onClick={() => onOffline(!offline)}
            help={help("offline")}
          />
          <Tile on={sleep.on} icon={<Moon size={22} strokeWidth={1.75} />} label="Sleep timer" value={sleep.label} onClick={() => go("sleep")} />
        </div>
        <StorageBar storage={storage} onOpen={() => go("storage")} onHelp={help("storage")} />
        <Recents recent={recent} onOpen={() => setRecentsOpen(true)} />
        {STANDALONE ? null : (
          <button type="button" className="ph-side-install ph-side-press" onClick={help("install")}>
            <SquarePlus size={20} strokeWidth={1.75} />
            Add to Home Screen
          </button>
        )}
      </m.nav>
      <RecentsDrawer open={recentsOpen} onClose={() => setRecentsOpen(false)} recent={recent} player={player} />
    </>
  );
}
