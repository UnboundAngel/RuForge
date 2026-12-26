import { Bot, FileText, FolderOpen, Trash2, Undo2, type IconType } from "@/components/icons/blade/icons";
import { MusicFloatingMenu, MusicMenuRow, MusicMenuSection, type MusicMenuTone } from "@/components/music/musicMenuUi";
import { MUSIC_MENU_ICON_SIZE, MUSIC_MENU_TONES } from "@/components/music/musicMenuTokens";
import { copyPlainText } from "@/lib/copyPlainText";
import {
  readDevCaptureMarks,
  readDevCapturePng,
  revealDevCapture,
  revertDevCapture,
  writeDevCaptureMarks,
  writeDevCapturePng,
} from "@/lib/devCaptureIpc";
import { notifyDevCapturesChanged } from "@/lib/devCapturesEvents";
import { useYieldDevCaptureViewerKeys } from "@/lib/devCaptureViewerStore";
import type { DevCaptureEntry } from "@/lib/devCapturesTypes";
import { useRuforgeStore } from "@/store/ruforgeStore";

type Props = {
  entry: DevCaptureEntry;
  anchor: { x: number; y: number } | null;
  onTrash: () => void;
  onClose: () => void;
};

async function copyWithToast(text: string, done: string) {
  const ok = await copyPlainText(text);
  useRuforgeStore.getState().notify(ok ? done : "Couldn't copy to the clipboard", ok ? "info" : "error");
}

/** The revert deletes the marked PNG and its marks, so Undo writes back copies read just before. */
async function revertWithUndo(name: string) {
  const notify = useRuforgeStore.getState().notify;
  try {
    const [png, marks] = await Promise.all([readDevCapturePng(name), readDevCaptureMarks(name)]);
    await revertDevCapture(name);
    notifyDevCapturesChanged();
    notify("Reverted to the original", "info", { label: "Undo", run: () => void undoRevert(name, png, marks) });
  } catch (e) {
    notify(`Couldn't revert the shot: ${String(e)}`, "error");
  }
}

async function undoRevert(name: string, png: Uint8Array, marks: string | null) {
  try {
    await writeDevCapturePng(name, png);
    if (marks != null) await writeDevCaptureMarks(name, marks);
    notifyDevCapturesChanged();
  } catch (e) {
    useRuforgeStore.getState().notify(`Couldn't undo the revert: ${String(e)}`, "error");
  }
}

export function ViewerMoreMenu({ entry, anchor, onTrash, onClose }: Props) {
  const open = anchor != null;
  useYieldDevCaptureViewerKeys(open);

  const fail = (what: string) => (e: unknown) => useRuforgeStore.getState().notify(`Couldn't ${what}: ${String(e)}`, "error");
  const showInFolder = () => void revealDevCapture(entry.name).catch(fail("open the folder"));
  const revert = () => void revertWithUndo(entry.name);
  const sections: { label: string; tone: MusicMenuTone; rows: { Icon: IconType; label: string; run: () => void; danger?: boolean }[] }[] = [
    {
      label: "File",
      tone: MUSIC_MENU_TONES.navigate,
      rows: [
        { Icon: FolderOpen, label: "Show in folder", run: showInFolder },
        { Icon: FileText, label: "Copy file name", run: () => void copyWithToast(entry.name, "File name copied") },
        { Icon: Bot, label: "Copy as prompt", run: () => void copyWithToast(`Look at ${entry.path}`, "Prompt copied") },
      ],
    },
    ...(entry.originalPath
      ? [{ label: "Marks", tone: MUSIC_MENU_TONES.file, rows: [{ Icon: Undo2, label: "Revert to original", run: revert }] }]
      : []),
    { label: "Trash", tone: MUSIC_MENU_TONES.file, rows: [{ Icon: Trash2, label: "Move to trash", run: onTrash, danger: true }] },
  ];

  return (
    <MusicFloatingMenu
      open={open}
      x={anchor?.x ?? 0}
      y={anchor?.y ?? 0}
      theme="library"
      measureKey={entry.name}
      ariaLabel="More for this shot"
      onClose={onClose}
    >
      {sections.map((s) => (
        <MusicMenuSection key={s.label} label={s.label} tone={s.tone}>
          {s.rows.map(({ Icon, label, run, danger }) => (
            <MusicMenuRow
              key={label}
              tone={s.tone}
              variant={danger ? "danger" : undefined}
              icon={<Icon size={MUSIC_MENU_ICON_SIZE} />}
              label={label}
              onClick={() => {
                run();
                onClose();
              }}
            />
          ))}
        </MusicMenuSection>
      ))}
    </MusicFloatingMenu>
  );
}
