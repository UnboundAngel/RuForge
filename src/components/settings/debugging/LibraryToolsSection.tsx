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
          title="Fill in missing song info"
          description="Looks up songs that were never matched on MusicBrainz, or have no artist genres yet, and saves what it finds next to each file."
          keywords="musicbrainz backfill genres enrich music metadata sidecar"
          onClick={() => setTool("metadata")}
        />
        <SettingItem
          title="Sort the library into folders"
          description="Moves everything loose in the media folder into Videos, Music and Playlists, one subfolder per item. Shows what moves before anything does."
          keywords="migrate library layout move folders buckets"
          onClick={() => setTool("migrate")}
        />
        <SettingItem
          title="Put playlist files in one folder"
          description="Moves a playlist's loose files into one numbered folder, so the library shows the playlist as a single stack."
          keywords="group playlist downloads regroup stack"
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
