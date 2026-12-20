import { useEffect, useState } from "react";
import { listOffline, removeOffline, type OfflineEntry } from "../../offline";
import { useOfflineState } from "../../offlineStore";
import { readSettings, writeSettings } from "../../settings";
import { formatBytes, removeAllSaved } from "../../storage";
import { openIntro } from "../../intro";
import { LimitPills } from "../IntroSheet";
import { PanelPage } from "./PanelPage";

/** What is saved on this phone, biggest first, each removable, plus the cap that decides when the oldest go. */
export function StoragePage({ onBack }: { onBack: () => void }) {
  const [entries, setEntries] = useState<OfflineEntry[] | null>(null);
  const [limit, setLimit] = useState(() => readSettings().storageLimitMb);
  const { saved, progress } = useOfflineState();
  useEffect(() => {
    let live = true;
    void listOffline().then((l) => live && setEntries([...l].sort((a, b) => b.byteSize - a.byteSize)));
    return () => {
      live = false;
    };
  }, [saved, progress.size]);
  const total = entries?.reduce((n, e) => n + e.byteSize, 0) ?? 0;
  const sub = entries ? `${entries.length} saved, ${formatBytes(total)}` : "Checking";
  return (
    <PanelPage title="Saved on this phone" sub={sub} onBack={onBack}>
      <h2 className="ph-panel-head">Storage limit</h2>
      <LimitPills
        value={limit}
        onChange={(mb) => {
          setLimit(mb);
          writeSettings({ ...readSettings(), storageLimitMb: mb });
        }}
      />
      <div className="ph-panel-actions">
        <button type="button" className="ph-panel-btn" onClick={() => openIntro("storage")}>How saving works</button>
        {entries && entries.length > 0 ? (
          <button type="button" className="ph-panel-btn" onClick={() => void removeAllSaved().then(() => setEntries([]))}>Remove all</button>
        ) : null}
      </div>
      {entries && entries.length === 0 ? <p className="ph-panel-note">dang.. nothing saved yet. Tap the arrow on a song to keep it here.</p> : null}
      <ul className="ph-panel-saved">
        {entries?.map((e) => (
          <li key={e.id} className="ph-panel-saved-row">
            <span className="ph-panel-saved-text">
              <span className="ph-panel-saved-title">{e.title}</span>
              <span className="ph-panel-saved-meta">{formatBytes(e.byteSize)}</span>
            </span>
            <button type="button" className="ph-panel-btn ph-panel-btn--quiet" onClick={() => void removeOffline(e.id)}>Remove</button>
          </li>
        ))}
      </ul>
    </PanelPage>
  );
}
