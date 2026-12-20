import { useState, type ReactNode, type RefObject } from "react";
import type { MediaFile } from "@/types";
import { PanelTrackRow } from "./PanelTrackRow";
import { NowPlayingRule } from "./NowPlayingRule";

type Props = {
  playingFile: MediaFile;
  /** The queued song held over this slot, if any; dropping it plays it. */
  incoming: MediaFile | null;
  scrolled: boolean;
  menuOpen: boolean;
  artistOf: (f: MediaFile) => string;
  label: (text: string) => ReactNode;
  onPlay: () => void;
  onMenu: (x: number, y: number) => void;
  slotRef: RefObject<HTMLDivElement | null>;
};

/** Sticky Now playing row that also takes a queued song dropped on it. */
export function NowPlayingSlot({ playingFile, incoming, scrolled, menuOpen, artistOf, label, onPlay, onMenu, slotRef }: Props) {
  // Keeps the last held song painted while it fades back out of the slot.
  const [shown, setShown] = useState<MediaFile | null>(incoming);
  if (incoming && incoming !== shown) setShown(incoming);
  const dropping = !!incoming;

  return (
    <div
      ref={slotRef}
      className="rf-panel-sticky rf-panel-slot shrink-0 z-10 pb-1"
      data-scrolled={scrolled ? "true" : "false"}
      data-dropping={dropping ? "true" : "false"}
    >
      <div className="rf-panel-labels">
        <span data-label="rest">{label("Now playing")}</span>
        <span data-label="drop" aria-hidden={!dropping}>
          {label("Play now")}
        </span>
      </div>
      <div className="relative">
        <div className="rf-panel-slot-fill" aria-hidden />
        <div className="rf-panel-slot-current">
          <PanelTrackRow
            file={playingFile}
            title={playingFile.name}
            artist={artistOf(playingFile)}
            active
            menuOpen={menuOpen}
            onPlay={onPlay}
            onMenu={onMenu}
          />
        </div>
        {shown && (
          <div
            className="rf-panel-slot-incoming absolute inset-0 pointer-events-none"
            data-in={dropping ? "true" : "false"}
            aria-hidden
          >
            <PanelTrackRow
              file={shown}
              title={shown.name}
              artist={artistOf(shown)}
              active={false}
              menuOpen={false}
              onPlay={onPlay}
              onMenu={onMenu}
            />
          </div>
        )}
      </div>
      <NowPlayingRule fallbackDuration={playingFile.duration} />
    </div>
  );
}
