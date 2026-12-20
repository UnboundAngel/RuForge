import { Copy, FolderOpen, FolderOutput, Image as ImageIcon, Ellipsis, type LucideIcon } from "lucide-react";
import { copyTranscriptForFile } from "@/copyTranscript";
import { transcriptRowsFor } from "./transcriptRows";
import { copyFilePath, openInFileManager } from "@/openInFileManager";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { MediaFile } from "@/types";
import { MusicMenuRow, MusicMenuSection } from "@/components/music/musicMenuUi";
import { MUSIC_MENU_ICON_SIZE, MUSIC_MENU_TONES } from "@/components/music/musicMenuTokens";
import { MusicMenuFlyoutNotch } from "@/components/music/musicMenuFlyout";

type Row = { label: string; Icon: LucideIcon; run: () => void };

function RowGroup({ label, rows, onClose }: { label: string; rows: Row[]; onClose: () => void }) {
  const tone = MUSIC_MENU_TONES.file;
  return (
    <MusicMenuSection label={label} tone={tone}>
      {rows.map(({ label: rowLabel, Icon, run }) => (
        <MusicMenuRow
          key={rowLabel}
          tone={tone}
          label={rowLabel}
          icon={<Icon size={MUSIC_MENU_ICON_SIZE} strokeWidth={2.25} />}
          onClick={() => {
            onClose();
            run();
          }}
        />
      ))}
    </MusicMenuSection>
  );
}

/**
 * File chores most people never touch (previews, export, transcripts, the folder) sit one hover
 * away on a notch beside Delete, so the card menu stays short and Delete stays where it is expected.
 */
export function VideoMoreFlyoutNotch({
  file,
  onExtract,
  onClose,
}: {
  file: MediaFile;
  onExtract: (file: MediaFile) => void;
  onClose: () => void;
}) {
  const openExportPanel = useRuforgeStore((s) => s.openExportPanel);
  const tools: Row[] = [
    { label: "Previews", Icon: ImageIcon, run: () => onExtract(file) },
    { label: "Export", Icon: FolderOutput, run: () => openExportPanel({ paths: [file.path], label: file.name }) },
  ];
  const transcript: Row[] = file.subtitlePath
    ? transcriptRowsFor(file).map(([variant, label, Icon]) => ({
        label,
        Icon,
        run: () => void copyTranscriptForFile(file, variant),
      }))
    : [];
  const location: Row[] = [
    { label: "Open folder", Icon: FolderOpen, run: () => void openInFileManager(file.path) },
    { label: "Copy path", Icon: Copy, run: () => void copyFilePath(file.path) },
  ];
  return (
    <MusicMenuFlyoutNotch
      ariaLabel="More file actions"
      icon={<Ellipsis size={MUSIC_MENU_ICON_SIZE} strokeWidth={2.25} />}
      renderFlyout={() => (
        <>
          <RowGroup label="Tools" rows={tools} onClose={onClose} />
          {transcript.length ? <RowGroup label="Transcript" rows={transcript} onClose={onClose} /> : null}
          <RowGroup label="Location" rows={location} onClose={onClose} />
        </>
      )}
    />
  );
}
