import { ClipboardCopy, Expand, Trash2, X } from "lucide-react";
import { MusicFloatingMenu, MusicMenuRow, MusicMenuSection } from "@/components/music/musicMenuUi";
import { MUSIC_MENU_ICON_SIZE, MUSIC_MENU_TONES } from "@/components/music/musicMenuTokens";

export type DevCaptureGridContextMenuState = {
  x: number;
  y: number;
};

type Props = {
  menu: DevCaptureGridContextMenuState | null;
  selectedCount: number;
  /** The one selected capture is an agent clip: there is no image to copy. */
  clip: boolean;
  onOpen: () => void;
  onCopy: () => void;
  onDelete: () => void;
  onClearSelection: () => void;
  onClose: () => void;
};

export function DevCaptureGridContextMenu({
  menu,
  selectedCount,
  clip,
  onOpen,
  onCopy,
  onDelete,
  onClearSelection,
  onClose,
}: Props) {
  const multi = selectedCount > 1;
  const icon = MUSIC_MENU_ICON_SIZE;
  const act = (fn: () => void) => () => {
    fn();
    onClose();
  };

  return (
    <MusicFloatingMenu
      open={menu != null}
      x={menu?.x ?? 0}
      y={menu?.y ?? 0}
      placement="cursor"
      theme="library"
      measureKey={selectedCount}
      ariaLabel="Capture options"
      onClose={onClose}
    >
      {multi ? (
        <MusicMenuSection label="Selection" tone={MUSIC_MENU_TONES.navigate}>
          <MusicMenuRow
            tone={MUSIC_MENU_TONES.navigate}
            icon={<X size={icon} strokeWidth={2.25} />}
            label="Clear selection"
            onClick={act(onClearSelection)}
          />
        </MusicMenuSection>
      ) : (
        <MusicMenuSection label="Capture" tone={MUSIC_MENU_TONES.playback}>
          <MusicMenuRow
            tone={MUSIC_MENU_TONES.playback}
            icon={<Expand size={icon} strokeWidth={2.25} />}
            label="Open"
            onClick={act(onOpen)}
          />
          {clip ? null : (
            <MusicMenuRow
              tone={MUSIC_MENU_TONES.playback}
              icon={<ClipboardCopy size={icon} strokeWidth={2.25} />}
              label="Copy image"
              onClick={act(onCopy)}
            />
          )}
        </MusicMenuSection>
      )}
      <MusicMenuSection label="File" tone={MUSIC_MENU_TONES.file}>
        <MusicMenuRow
          tone={MUSIC_MENU_TONES.file}
          variant="danger"
          icon={<Trash2 size={icon} strokeWidth={2.25} />}
          label={multi ? `Move ${selectedCount} captures to trash` : "Move to trash"}
          onClick={act(onDelete)}
        />
      </MusicMenuSection>
    </MusicFloatingMenu>
  );
}
