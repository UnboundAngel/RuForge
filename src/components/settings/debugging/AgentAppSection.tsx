import { useEffect, useRef, useState } from "react";
import { Film, Image as ImageIcon } from "@/components/icons/blade/icons";
import { useRuforgeStore } from "../../../store/ruforgeStore";
import { useIntervalTick } from "../../../hooks/useIntervalTick";
import { copyPlainText } from "../../../lib/copyPlainText";
import { devCaptureThumb } from "../../../lib/devCaptureIpc";
import { notifyDevCapturesChanged } from "../../../lib/devCapturesEvents";
import { isDevCaptureClip } from "../../../lib/devCapturesTypes";
import { openDevCaptureByName } from "../../../lib/devCaptureViewerStore";
import { FallbackImg } from "../../ui/FallbackImg";
import {
  AGENT_APP_PROMPT,
  describeAgentApp,
  describeLastCapture,
  readAgentAppStatus,
  runAgentApp,
  type AgentAppStatus,
} from "../../../lib/agentApp";
import { SettingItem, SettingsSection } from "../settingsChrome";
import { SettingsActionRow, SettingsButton } from "../SettingsButton";

const KEYWORDS = "agent app screenshot shot record clip hidden second copy cdp 9223 ai claude";

/** The viewer morphs open from this thumb and back into it. */
function LastCaptureThumb({ name, thumbRef, onOpen }: { name: string; thumbRef: React.RefObject<HTMLButtonElement | null>; onOpen: () => void }) {
  const clip = isDevCaptureClip(name);
  const [path, setPath] = useState<string | null>(null);
  useEffect(() => {
    setPath(null);
    if (clip) return;
    let live = true;
    devCaptureThumb(name).then(
      (p) => live && setPath(p),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [name, clip]);
  const Icon = clip ? Film : ImageIcon;
  return (
    <button
      ref={thumbRef}
      type="button"
      aria-label="Open in viewer"
      className="flex h-[30px] w-12 shrink-0 items-center justify-center overflow-hidden rounded-[6px] bg-stone-800 text-stone-400"
      onClick={onOpen}
    >
      <FallbackImg src={path} local thumb className="h-full w-full object-cover" fallback={<Icon size={14} />} />
    </button>
  );
}

/** Dev builds on Windows only: the agent docs are private, so this row is how anyone on a checkout finds the tool. */
export function AgentAppSection({ active }: { active: boolean }) {
  const notify = useRuforgeStore((s) => s.notify);
  const devTools = useRuforgeStore((s) => s.settings.showDebuggingSettings);
  const [status, setStatus] = useState<AgentAppStatus | null>(null);
  const [busy, setBusy] = useState<"start" | "stop" | null>(null);
  const tick = useIntervalTick(4000);
  const thumbRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!active) return;
    let live = true;
    readAgentAppStatus().then(
      (s) => live && setStatus(s),
      () => live && setStatus(null),
    );
    return () => {
      live = false;
    };
  }, [active, tick, busy]);

  // A new agent capture was filed into Bug screenshots by a script, which cannot ping this window itself.
  const capturedAt = status?.lastCapture?.at ?? 0;
  useEffect(() => {
    if (capturedAt) notifyDevCapturesChanged();
  }, [capturedAt]);

  if (!status?.available) return null;

  const run = async (action: "start" | "stop") => {
    setBusy(action);
    try {
      await runAgentApp(action);
      notify(action === "start" ? "Agent app started off-screen." : "Agent app stopped.");
    } catch (e) {
      notify(String(e), "error");
    } finally {
      setBusy(null);
    }
  };

  const copyPrompt = async () => {
    const ok = await copyPlainText(AGENT_APP_PROMPT);
    notify(ok ? "Agent prompt copied. Paste it into any agent chat." : "Could not copy the prompt.", ok ? undefined : "error");
  };

  const last = describeLastCapture(status);
  // Bug screenshots only renders with the dev tools setting on, so without it there is nothing to open into.
  const openable = last.file != null && devTools;
  const openLast = () => {
    if (!last.file) return;
    notifyDevCapturesChanged();
    void openDevCaptureByName(last.file, { kind: "agent-row", el: thumbRef.current });
  };

  const action = status.running ? "stop" : "start";
  const label = busy === "start" ? "Starting..." : busy === "stop" ? "Stopping..." : status.running ? "Stop" : "Start";

  return (
    <SettingsSection title="Agent app" keywords={KEYWORDS}>
      <SettingItem
        title="Status"
        description={describeAgentApp(status)}
        keywords="status running stopped last used"
        control={
          <SettingsButton disabled={status.isAgent || busy !== null} onClick={() => void run(action)}>
            {label}
          </SettingsButton>
        }
      />
      {status.isAgent ? null : (
        <SettingItem
          title={last.title}
          description={last.description}
          keywords="last shot clip capture open bug screenshots"
          onClick={openable ? openLast : undefined}
          control={
            openable && last.file ? (
              <span className="flex items-center gap-3">
                <LastCaptureThumb name={last.file} thumbRef={thumbRef} onOpen={openLast} />
                <SettingsButton onClick={openLast}>Open</SettingsButton>
              </span>
            ) : undefined
          }
        />
      )}
      <SettingsActionRow
        title="Agent prompt"
        description="A hidden second copy of this dev build that agents screenshot and record, so your own window stays yours. Copy the prompt into any agent chat to point it there."
        keywords="prompt copy instructions"
        action="Copy"
        onAction={() => void copyPrompt()}
      />
    </SettingsSection>
  );
}
