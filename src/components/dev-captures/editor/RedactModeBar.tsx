import { useEffect, useRef } from "react";
import { getMark, useEditorDoc } from "./doc/editorDocStore";
import { REDACT_MODES, type RedactMode } from "./doc/markTypes";
import { OptionPill, SWATCH_CLASS } from "./OptionPill";
import { burnRedact, type RedactMark } from "./render/redactFill";
import { setRedactMode, useRedactMode } from "./tools/redact";

const SWATCH_W = 48;
const SWATCH_H = 32;
const SWATCH: RedactMark = { kind: "redact", id: "swatch", seed: 1, color: "red", width: "m", hand: false, mode: "solid", x: 0, y: 0, w: SWATCH_W, h: SWATCH_H };
const LABELS: Record<RedactMode, string> = { solid: "Solid", noise: "Noise", frosted: "Frosted" };

/** Painted by the export burn itself, so the swatch is exactly what a saved box looks like. */
function Swatch({ mode }: { mode: RedactMode }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const img = ctx.createImageData(SWATCH_W, SWATCH_H);
    burnRedact({ ...SWATCH, mode }, 0.5, img.data, { x: 0, y: 0, w: SWATCH_W, h: SWATCH_H });
    ctx.putImageData(img, 0, 0);
  }, [mode]);
  return <canvas ref={ref} width={SWATCH_W} height={SWATCH_H} aria-hidden className={SWATCH_CLASS} />;
}

const OPTIONS = REDACT_MODES.map((m) => ({ id: m, label: LABELS[m], swatch: <Swatch mode={m} /> }));

/** Under the toolbar while Redact is the tool or a redact box is selected; B again steps through the same modes. */
export function RedactModeBar({ hidden }: { hidden: boolean }) {
  const redacting = useEditorDoc((s) => s.tool === "redact" || [...s.selection].some((id) => getMark(id)?.kind === "redact"));
  const mode = useRedactMode((s) => s.mode);

  return <OptionPill show={redacting && !hidden} label="Redact style" options={OPTIONS} value={mode} onPick={setRedactMode} />;
}
