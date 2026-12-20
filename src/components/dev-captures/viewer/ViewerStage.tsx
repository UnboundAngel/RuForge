import { AnimatePresence } from "motion/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { HTMLAttributes } from "react";
import type { DevCaptureEntry } from "@/lib/devCapturesTypes";
import { sideZones, slotFor, type Rect, type Size } from "./viewerLayout";
import { ViewerSlide, type SlideRefs } from "./ViewerSlide";

const WINDOW_BACK = 2;
const WINDOW_AHEAD = 2;
/** Full images decode for 1 back and 2 ahead (PhotoSwipe's preload); the outer slots keep the thumb only. */
const FULL_BACK = 1;

type Props = {
  list: DevCaptureEntry[];
  index: number;
  fitFor: (entry: DevCaptureEntry) => Rect;
  view: Size;
  /** The shot the origin thumb shows; it reuses that bitmap under the full image. */
  originName: string | null;
  originSrc: string | null;
  opening: boolean;
  closing: boolean;
  zoomed: boolean;
  refs: SlideRefs;
  pointer: HTMLAttributes<HTMLDivElement>;
  onDims: (name: string, size: Size) => void;
  onNav: (to: number) => void;
};

function Zone({ side, rect, onClick }: { side: "prev" | "next"; rect: Rect; onClick: () => void }) {
  const Icon = side === "prev" ? ChevronLeft : ChevronRight;
  return (
    <div
      role="button"
      tabIndex={-1}
      aria-label={side === "prev" ? "Previous shot" : "Next shot"}
      data-rf-viewer-zone={side}
      className="rf-capture-viewer-zone absolute z-[3]"
      style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
      onClick={onClick}
    >
      <span className="rf-capture-viewer-zone-arrow" style={side === "prev" ? { right: 16 } : { left: 16 }}>
        <span aria-hidden className="rf-shelf-arrow-shade absolute inset-0" />
        <Icon size={26} strokeWidth={2.5} className="relative" />
      </span>
    </div>
  );
}

function windowSlides({ list, index, fitFor, originName, originSrc, opening, closing, refs, pointer, onDims, onNav }: Props) {
  const fitW = (o: number) => fitFor(list[index + o]!).w;
  const slides = [];
  for (let d = -WINDOW_BACK; d <= WINDOW_AHEAD; d++) {
    const entry = list[index + d];
    if (!entry) continue;
    const current = d === 0;
    slides.push(
      <ViewerSlide
        key={entry.name}
        entry={entry}
        fit={fitFor(entry)}
        slot={slotFor(d, fitW)}
        d={d}
        full={d >= -FULL_BACK}
        openedOn={opening && current}
        closing={closing}
        thumbSrc={entry.name === originName ? originSrc : null}
        refs={current ? refs : null}
        onDims={onDims}
        onNav={Math.abs(d) === 1 && !closing ? () => onNav(index + d) : null}
        pointer={current ? pointer : null}
      />,
    );
  }
  return slides;
}

export function ViewerStage(props: Props) {
  const { list, index, fitFor, view, closing, zoomed, onNav } = props;
  const current = list[index];
  if (!current) return null;
  const zones = sideZones(fitFor(current), view);
  const showZones = !zoomed && !closing;

  return (
    <>
      <AnimatePresence initial={false}>{windowSlides(props)}</AnimatePresence>
      {showZones && index > 0 ? <Zone side="prev" rect={zones.prev} onClick={() => onNav(index - 1)} /> : null}
      {showZones && index < list.length - 1 ? <Zone side="next" rect={zones.next} onClick={() => onNav(index + 1)} /> : null}
    </>
  );
}
