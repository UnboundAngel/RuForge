import { useState, type MouseEvent } from "react";
import type { IconType } from "@/components/icons/blade/icons";
import { MusicFloatingMenu, MusicMenuRow, MusicMenuSection } from "@/components/music/musicMenuUi";
import { MUSIC_MENU_ICON_SIZE, MUSIC_MENU_TONES } from "@/components/music/musicMenuTokens";
import { menuAnchorPoint } from "@/components/music/musicMenuPlacement";
import { useYieldDevCaptureViewerKeys } from "@/lib/devCaptureViewerStore";
import { formatChord } from "@/lib/hotkeys";
import { ICON } from "../viewer/ViewerTopBar";
import { setTool, type EditorTool } from "./doc/editorDocStore";
import type { ToolDef } from "./keymap";
import { ToolButton } from "./ToolButton";

export function ToolToggle({ t, tool }: { t: ToolDef; tool: EditorTool }) {
  return (
    <ToolButton bare label={t.label} description={t.description} shortcut={formatChord(t.key)} pressed={tool === t.id} onClick={() => setTool(t.id)}>
      <t.Icon size={ICON} />
    </ToolButton>
  );
}

type Props = {
  label: string;
  sections: readonly (readonly ToolDef[])[];
  tool: EditorTool;
  Icon: IconType;
  /** Shapes: the first click takes the last tool used, a click on the active one opens the list. */
  quick?: boolean;
};

/** One pill button over several tools; it wears the active tool's icon, so a picked tool stays visible. */
export function ToolMenu({ label, sections, tool, Icon, quick }: Props) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  useYieldDevCaptureViewerKeys(at != null);
  const tools = sections.flat();
  const active = tools.find((t) => t.id === tool);
  const [last, setLast] = useState(tools[0]!);
  if (active && active !== last) setLast(active);
  const shown = active ?? (quick ? last : undefined);
  const ShownIcon = shown?.Icon ?? Icon;
  const others = tools.filter((t) => t !== last).map((t) => t.label);
  const open = (e: MouseEvent<HTMLButtonElement>) => setAt(menuAnchorPoint(e.currentTarget, "start"));
  const pick = (t: ToolDef) => {
    setTool(t.id);
    setAt(null);
  };

  return (
    <>
      <ToolButton
        bare
        label={quick ? last.label : label}
        description={quick ? `${last.description} Click again for ${others.join(" or ")}.` : undefined}
        shortcut={quick ? formatChord(last.key) : undefined}
        pressed={active != null}
        expanded={at != null}
        onClick={(e) => (quick && !active ? setTool(last.id) : open(e))}
      >
        <ShownIcon size={ICON} />
        {quick ? (
          <svg viewBox="0 0 4 4" aria-hidden className="absolute bottom-[7px] right-[7px] size-1 fill-current opacity-60">
            <path d="M4 0V4H0Z" />
          </svg>
        ) : null}
      </ToolButton>
      <MusicFloatingMenu open={at != null} x={at?.x ?? 0} y={at?.y ?? 0} theme="library" ariaLabel={label} onClose={() => setAt(null)}>
        {sections.map((s) => (
          <MusicMenuSection key={s[0]!.id} label={s.map((t) => t.label).join(", ")}>
            {s.map((t) => (
              <MusicMenuRow
                key={t.id}
                tone={MUSIC_MENU_TONES.navigate}
                active={t.id === tool}
                icon={<t.Icon size={MUSIC_MENU_ICON_SIZE} />}
                label={t.label}
                trailing={<span className="shrink-0 text-[11px] text-white/45">{formatChord(t.key)}</span>}
                onClick={() => pick(t)}
              />
            ))}
          </MusicMenuSection>
        ))}
      </MusicFloatingMenu>
    </>
  );
}
