import { Camera, Images, Pencil } from "lucide-react";
import { MusicFloatingMenu, MusicMenuRow, MusicMenuSection } from "@/components/music/musicMenuUi";
import { MUSIC_MENU_ICON_SIZE, MUSIC_MENU_TONES } from "@/components/music/musicMenuTokens";

export type DevCaptureTriggerContextMenuState = {
  x: number;
  y: number;
};

type Props = {
  menu: DevCaptureTriggerContextMenuState | null;
  hasLastCapture: boolean;
  capturing: boolean;
  onCapture: () => void;
  onEditLast: () => void;
  onOpenLibrary: () => void;
  onClose: () => void;
};

export function DevCaptureTriggerContextMenu({
  menu,
  hasLastCapture,
  capturing,
  onCapture,
  onEditLast,
  onOpenLibrary,
  onClose,
}: Props) {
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
      ariaLabel="Capture options"
      onClose={onClose}
    >
      <MusicMenuSection label="Captures" tone={MUSIC_MENU_TONES.playback}>
        <MusicMenuRow
          tone={MUSIC_MENU_TONES.playback}
          icon={<Camera size={icon} strokeWidth={2.25} />}
          label="Capture screen"
          disabled={capturing}
          onClick={act(onCapture)}
        />
        <MusicMenuRow
          tone={MUSIC_MENU_TONES.playback}
          icon={<Pencil size={icon} strokeWidth={2.25} />}
          label="Edit last"
          disabled={!hasLastCapture}
          onClick={act(onEditLast)}
        />
        <MusicMenuRow
          tone={MUSIC_MENU_TONES.playback}
          icon={<Images size={icon} strokeWidth={2.25} />}
          label="Bug screenshots"
          onClick={act(onOpenLibrary)}
        />
      </MusicMenuSection>
    </MusicFloatingMenu>
  );
}
