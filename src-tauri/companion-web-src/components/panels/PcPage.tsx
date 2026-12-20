import { useEffect, useState } from "react";
import { fetchServerVersion } from "../../api";
import { usePing } from "../sidebar/drawerData";
import { PanelPage } from "./PanelPage";

type Props = { name: string; offline: boolean; onOffline: (on: boolean) => void; onBack: () => void };

/** What this phone is paired with: the PC's name, link state, speed and version. */
export function PcPage({ name, offline, onOffline, onBack }: Props) {
  const ping = usePing(true, !offline);
  const [version, setVersion] = useState<string | null | undefined>(undefined);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    void fetchServerVersion().then((v) => live && setVersion(v));
    return () => {
      live = false;
    };
  }, [tries]);
  const reachable = version !== undefined && version !== null;
  const rows: [string, string][] = [
    ["Status", offline ? "Offline mode, playing what's saved" : version === undefined ? "Checking" : reachable ? "Connected" : "Not reachable"],
    ["Speed", ping === null ? "Not measured" : `${ping} ms`],
    ["RuForge on the PC", version ? `v${version}` : "Unknown"],
    ["Address", window.location.host],
  ];
  return (
    <PanelPage title={name} sub="The PC this phone is paired with" onBack={onBack}>
      <dl className="ph-panel-facts">
        {rows.map(([k, v]) => (
          <div key={k} className="ph-panel-fact">
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="ph-panel-actions">
        <button type="button" className="ph-panel-btn" onClick={() => setTries((n) => n + 1)}>Check again</button>
        <button type="button" className="ph-panel-btn" onClick={() => onOffline(!offline)}>
          {offline ? "Go back online" : "Switch to offline mode"}
        </button>
      </div>
      <p className="ph-panel-note">To pair again, open Companion in RuForge on the PC and enter the new code here.</p>
    </PanelPage>
  );
}
