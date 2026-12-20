import { useEffect } from "react";
import { useToolsDemo } from "./welcomeDemo";
import { installTools, refreshToolsStatus } from "@/lib/toolsInstallFlow";
import { useToolsInstallStore } from "@/store/toolsInstallStore";
import { codecRow, toolsRow, type RunState } from "./welcomeSetupState";
import type { DemoToolsScenario } from "./welcomeStore";

/**
 * Live state of the setup rows, read from the same store the title bar ring uses. `demo` swaps in
 * the debugging replay: a faked download, so every state can be watched with the tools installed.
 */
export function useWelcomeSetup(demo: boolean, scenario: DemoToolsScenario) {
  const status = useToolsInstallStore((s) => s.status);
  const phase = useToolsInstallStore((s) => s.phase);
  const installKind = useToolsInstallStore((s) => s.kind);
  const tool = useToolsInstallStore((s) => s.tool);
  const step = useToolsInstallStore((s) => s.step);
  const fraction = useToolsInstallStore((s) => s.fraction);
  const error = useToolsInstallStore((s) => s.error);

  useEffect(() => {
    void refreshToolsStatus();
  }, []);

  const replay = useToolsDemo(demo, status, scenario);
  const run: RunState = replay.run ?? { status, phase, installKind, tool, step, fraction, error };
  // Unknown until the status lands; a guessed size would be wrong, so the label goes without one.
  const bytes = run.status?.downloadBytes ?? 0;
  const downloadMb = bytes > 0 ? Math.max(1, Math.round(bytes / (1024 * 1024))) : null;
  const download = demo ? replay.start : () => void installTools();
  return { tools: toolsRow(run), codec: codecRow(run), downloadMb, download };
}
