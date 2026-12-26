import { useEditorDoc } from "./doc/editorDocStore";
import { CANVAS_BGS, canvasBg, type CanvasBg } from "./doc/markTypes";
import { OptionPill, SWATCH_CLASS } from "./OptionPill";
import { setCanvasBg } from "./tools/crop";

const LABELS: Record<CanvasBg, string> = { white: "White", black: "Black", clear: "Transparent" };
const OPTIONS = (Object.keys(CANVAS_BGS) as CanvasBg[]).map((bg) => ({
  id: bg,
  label: LABELS[bg],
  swatch: (
    <span
      aria-hidden
      className={bg === "clear" ? `rf-capture-checker ${SWATCH_CLASS}` : SWATCH_CLASS}
      style={bg === "clear" ? undefined : { background: CANVAS_BGS[bg] }}
    />
  ),
}));

/** Crop tool only: what fills the canvas a crop grows past the image. Shown before any growth, to hint the canvas can grow. */
export function CanvasBgBar({ show }: { show: boolean }) {
  const bg = useEditorDoc((s) => canvasBg(s.history.present));
  return <OptionPill show={show} label="Canvas color" title="Canvas" options={OPTIONS} value={bg} onPick={setCanvasBg} />;
}
