import type { ReactNode } from "react";
import { MusicFloatingMenu } from "@/components/music/musicMenuUi";
import { Switch } from "@/components/ui/Switch";
import { formatChord } from "@/lib/hotkeys";
import { useYieldDevCaptureViewerKeys } from "@/lib/devCaptureViewerStore";
import { setStyle, useEditorDoc } from "./doc/editorDocStore";
import { COLOR_IDS, MARK_COLORS, strokeWidth, WIDTH_IDS, type WidthId } from "./doc/markTypes";
import { COLOR_KEYS, editorShortcut } from "./keymap";

export const STYLE_POPOVER_W = 248;

const WIDTH_NAMES: Record<WidthId, string> = { s: "Thin", m: "Medium", l: "Thick", xl: "Extra thick" };

/** Screen px of the sample stroke for a width preset. */
export const widthSamplePx = (w: WidthId) => strokeWidth(w, 1) / 2 + 1;

const capitalized = (s: string) => s[0]!.toUpperCase() + s.slice(1);

function SwitchRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between px-1 text-[13px] text-stone-300">
      {label}
      <Switch size="sm" label={label} checked={checked} onChange={onChange} />
    </label>
  );
}

function Row({ children }: { children: ReactNode }) {
  return <div className="flex gap-1">{children}</div>;
}

type Props = { anchor: { x: number; y: number } | null; onClose: () => void };

/** Colors, widths, fill and the hand-drawn look; changes restyle the selection and set the default. */
export function StylePopover({ anchor, onClose }: Props) {
  const style = useEditorDoc((s) => s.style);
  useYieldDevCaptureViewerKeys(anchor != null);

  return (
    <MusicFloatingMenu
      open={anchor != null}
      x={anchor?.x ?? 0}
      y={anchor?.y ?? 0}
      theme="library"
      width={STYLE_POPOVER_W}
      ariaLabel="Ink style"
      onClose={onClose}
    >
      <div className="flex flex-col gap-3 p-1">
        <Row>
          {COLOR_IDS.map((c, i) => (
            <button
              key={c}
              type="button"
              className="rf-capture-swatch"
              style={{ background: MARK_COLORS[c] }}
              aria-label={capitalized(c)}
              aria-pressed={style.color === c}
              data-tooltip={capitalized(c)}
              data-tooltip-shortcut={formatChord(COLOR_KEYS[i]!)}
              onClick={() => setStyle({ color: c })}
            />
          ))}
        </Row>
        <Row>
          {WIDTH_IDS.map((w) => (
            <button
              key={w}
              type="button"
              className="rf-capture-width"
              aria-label={WIDTH_NAMES[w]}
              aria-pressed={style.width === w}
              data-tooltip={WIDTH_NAMES[w]}
              data-tooltip-shortcut={`${editorShortcut("widthDown")} ${editorShortcut("widthUp")}`}
              onClick={() => setStyle({ width: w })}
            >
              <span className="w-6 rounded-full bg-current" style={{ height: widthSamplePx(w) }} />
            </button>
          ))}
        </Row>
        <SwitchRow label="Fill" checked={style.fill} onChange={(fill) => setStyle({ fill })} />
        <SwitchRow label="Hand-drawn" checked={style.hand} onChange={(hand) => setStyle({ hand })} />      </div>
    </MusicFloatingMenu>
  );
}
