import { useState } from "react";
import { useRuforgeStore } from "../../../store/ruforgeStore";
import { galleryScanRootsFromStore } from "../../../lib/libraryConfig";
import { RegroupPlaylistModal } from "../../RegroupPlaylistModal";
import { MigrateLibraryModal } from "../../MigrateLibraryModal";
import { MusicMetaBackfillModal } from "../../MusicMetaBackfillModal";
import { SettingItem, SettingsSection } from "../settingsChrome";

type LibraryTool = "metadata" | "migrate" | "regroup";

export function LibraryToolsSection() {
  const outputDir = useRuforgeStore((s) => s.outputDir);
  const internalVault = useRuforgeStore((s) => s.internalVault);
  const libraryScanDirs = useRuforgeStore((s) => s.libraryScanDirs);
  const [tool, setTool] = useState<LibraryTool | null>(null);
  const close = () => setTool(null);

  return (
    <>
      <SettingsSection
        title="Library tools"
        keywords="library migrate metadata sidecar playlist folder maintenance"
      >
        <SettingItem
          title="Enrich music metadata"
          description="Scan library audio for missing sidecars and patch legacy sidecars without artist genres. Always includes artist tag stamping."
          keywords="musicbrainz backfill genres"
          onClick={() => setTool("metadata")}
        />
        <SettingItem
          title="Migrate library layout"
          description="Reorganize the flat media root into Videos/, Music/, and Playlists/ bucket folders with per-item subfolders. Preview first, then confirm to move."
          keywords="move folders buckets"
          onClick={() => setTool("migrate")}
        />
        <SettingItem
          title="Group playlist downloads"
          description="Move flat playlist files into a numbered subfolder so Media shows one stack card."
          keywords="regroup stack"
          onClick={() => setTool("regroup")}
        />
      </SettingsSection>
      <RegroupPlaylistModal open={tool === "regroup"} onClose={close} customOutputDir={outputDir} />
      <MigrateLibraryModal open={tool === "migrate"} onClose={close} libraryRoot={internalVault} />
      <MusicMetaBackfillModal
        open={tool === "metadata"}
        onClose={close}
        roots={galleryScanRootsFromStore({ internalVault, libraryScanDirs })}
      />
    </>
  );
}
