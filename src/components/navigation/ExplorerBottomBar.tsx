import { useState } from "react";
import { Download, Link2, ListVideo, Loader2, Pause, Play } from "@/components/icons/blade/icons";
import { cn } from "@/lib/utils";
import { RippleBtn } from "@/components/music/MusicRippleButton";
import { ExploreBarFrame, ExploreBarPasteForm } from "@/components/ui/ExploreBar";
import { EXPLORE_BAR_BTN } from "@/components/ui/exploreBarBtn";
import { explorerPageLabel, resolveExplorerPasteUrl } from "./explorerPageLabel";
import { useExplorerPageDownload, type ExplorerVideoStatus } from "./useExplorerPageDownload";

type Props = {
  url: string;
  storageBlocksNewDownloads: boolean;
  onNavigate: (url: string) => void;
};

const BTN = cn(EXPLORE_BAR_BTN, "hover:text-stone-50");
const PRIMARY = cn(BTN, "ml-auto text-stone-50");
const ACCENT_ICON = "text-[color:var(--accent)]";

function videoButton(status: ExplorerVideoStatus, storageFull: boolean) {
  switch (status.kind) {
    case "downloading":
      return { Icon: Loader2, spin: true, label: `Downloading ${status.percent}%`, tip: "Open Downloads" };
    case "queued":
      return { Icon: Loader2, spin: true, label: "Queued", tip: "Open Downloads" };
    case "paused":
      return { Icon: Pause, spin: false, label: "Paused", tip: "Resume download" };
    case "library":
      return { Icon: Play, spin: false, label: "In library", tip: "Play your downloaded copy" };
    default:
      return {
        Icon: Download,
        spin: false,
        label: "Download",
        tip: storageFull ? "Your storage is full" : "Download this video",
      };
  }
}

/** Video-mode twin of the Music Explore bar: what the page is, and the one action that fits it. */
export function ExplorerBottomBar({ url, storageBlocksNewDownloads, onNavigate }: Props) {
  const [pasting, setPasting] = useState(false);
  const { video, playlist, status, actOnVideo, openPlaylist } = useExplorerPageDownload(
    url,
    storageBlocksNewDownloads,
  );
  const primary = video ? videoButton(status, storageBlocksNewDownloads) : null;

  return (
    <ExploreBarFrame
      theme="video"
      label={explorerPageLabel(url)}
      className="bg-[color:var(--rf-bezel)]"
      paste={
        pasting ? (
          <ExploreBarPasteForm
            theme="video"
            placeholder="youtube.com or youtu.be link"
            resolve={resolveExplorerPasteUrl}
            onResolved={(next) => {
              setPasting(false);
              onNavigate(next);
            }}
            onCancel={() => setPasting(false)}
          />
        ) : null
      }
    >
      {!video && !playlist && (
        <RippleBtn type="button" onClick={() => setPasting(true)} className={BTN} data-tooltip="Open a YouTube link">
          <Link2 size={15} />
          <span>Paste link</span>
        </RippleBtn>
      )}
      {playlist && (
        <RippleBtn
          type="button"
          onClick={openPlaylist}
          className={video ? BTN : PRIMARY}
          data-tooltip="Pick videos from this playlist"
        >
          {video ? <ListVideo size={15} /> : <Download size={15} className={ACCENT_ICON} />}
          <span>Download playlist</span>
        </RippleBtn>
      )}
      {primary && (
        <RippleBtn type="button" onClick={() => void actOnVideo()} className={PRIMARY} data-tooltip={primary.tip}>
          <primary.Icon size={15} className={cn(ACCENT_ICON, primary.spin && "animate-spin")} />
          <span className="tabular-nums">{primary.label}</span>
        </RippleBtn>
      )}
    </ExploreBarFrame>
  );
}
