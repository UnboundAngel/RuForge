import { useEffect } from "react";
import { Bot, FileText, FolderOpen, Trash2, type LucideIcon } from "lucide-react";
import { MusicFloatingMenu, MusicMenuRow, MusicMenuSection, type MusicMenuTone } from "@/components/music/musicMenuUi";
import { MUSIC_MENU_ICON_SIZE, MUSIC_MENU_TONES } from "@/components/music/musicMenuTokens";
import { copyPlainText } from "@/lib/copyPlainText";
import { yieldDevCaptureViewerKeys } from "@/lib/devCaptureViewerStore";
import type { DevCaptureEntry } from "@/lib/devCapturesTypes";
import { openInFileManager } from "@/openInFileManager";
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

export function ViewerMoreMenu({ entry, anchor, onTrash, onClose }: Props) {
  const open = anchor != null;
  // The menu owns Esc and arrows while it is open; the viewer's key owner steps aside.
  useEffect(() => {
    if (!open) return;
    yieldDevCaptureViewerKeys(1);
    return () => yieldDevCaptureViewerKeys(-1);
  }, [open]);

  const showInFolder = () =>
    void openInFileManager(entry.path).catch((e) =>
      useRuforgeStore.getState().notify(`Couldn't open the folder: ${String(e)}`, "error"),
    );
  const sections: { label: string; tone: MusicMenuTone; rows: { Icon: LucideIcon; label: string; run: () => void; danger?: boolean }[] }[] = [
    {
      label: "File",
      tone: MUSIC_MENU_TONES.navigate,
      rows: [
        { Icon: FolderOpen, label: "Show in folder", run: showInFolder },
        { Icon: FileText, label: "Copy file name", run: () => void copyWithToast(entry.name, "File name copied") },
        { Icon: Bot, label: "Copy as prompt", run: () => void copyWithToast(`Look at ${entry.path}`, "Prompt copied") },
      ],
    },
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
              icon={<Icon size={MUSIC_MENU_ICON_SIZE} strokeWidth={2.25} />}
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
