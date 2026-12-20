import { FallbackImg } from "@/components/ui/FallbackImg";
import { InkSteps, type InkStep } from "@/components/steps/InkSteps";
import { coverPathChain } from "@/albumCoverPath";
import type { MediaFile } from "@/types";
import { MusicMissingCover } from "../MusicMissingCover";
import type { StopState } from "./musicChapterLogic";

function ExploreButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="rf-music-chapter-btn" onClick={onClick}>
      {label}
    </button>
  );
}

/** Your first saved song, cover and all, so the last step is that song and not a generic button. */
function FirstSong({ file, onPlay }: { file: MediaFile; onPlay: () => void }) {
  const name = `${file.name}, ${file.artist ?? file.albumArtist ?? "Unknown artist"}`;
  return (
    <span className="flex items-center gap-3">
      <span data-tooltip={name} className="flex">
        <FallbackImg
          src={coverPathChain(file)}
          local
          thumb
          alt={name}
          className="h-9 w-9 rounded-md object-cover"
          fallback={<MusicMissingCover className="h-9 w-9 rounded-md" />}
        />
      </span>
      <button type="button" className="rf-music-chapter-btn" onClick={onPlay}>
        Play it
      </button>
    </span>
  );
}

/** Explore, listen, find it in your library: one line each, saying what you get, with the button for it on the line. */
export function MusicChapterStops({ stops, first, onOpenExplore, onPlayFirst }: {
  stops: StopState[];
  first: MediaFile | undefined;
  onOpenExplore: () => void;
  onPlayFirst: () => void;
}) {
  const steps: InkStep[] = [
    {
      id: "find",
      label: "Open Explore, YouTube Music runs right in here",
      done: stops[0] === "done",
      anchor: "chapter-find",
      action: <ExploreButton label="Open Explore" onClick={onOpenExplore} />,
    },
    {
      id: "save",
      label: "Play anything, it saves to your library on its own",
      done: stops[1] === "done",
      anchor: "chapter-listen",
      action: <ExploreButton label="Back to Explore" onClick={onOpenExplore} />,
    },
    {
      id: "play",
      label: "Play it from your library, no ads, no tabs",
      done: stops[2] === "done",
      action: first ? <FirstSong file={first} onPlay={onPlayFirst} /> : null,
    },
  ];
  return <InkSteps steps={steps} size="card" numbered spotlight />;
}
