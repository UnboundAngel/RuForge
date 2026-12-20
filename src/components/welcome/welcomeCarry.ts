import type { WelcomeDownload } from "./useWelcomeDownload";
import { workingCarry, type SetupRowState } from "./welcomeSetupState";

const TITLE_MAX = 22;

const shorten = (title: string) => (title.length > TITLE_MAX ? `${title.slice(0, TITLE_MAX - 1).trimEnd()}...` : title);

/**
 * What the pen carries at its nib. `busy` is for work with no bytes to show yet (starting, checking,
 * unpacking), where the nib breathes so it never reads as stuck.
 */
export function welcomeCarry(
  step: number,
  tools: SetupRowState,
  codec: SetupRowState | null,
  dl: Pick<WelcomeDownload, "phase" | "percent" | "title">,
): { carry: string; busy: boolean } {
  if (step <= 1 && tools.kind === "working") return { carry: workingCarry(tools), busy: tools.stage !== "downloading" };
  if (step <= 1 && codec?.kind === "working") return { carry: `codec pack  ${codec.percent}%`, busy: false };
  if (step === 1 && dl.phase === "downloading") {
    return { carry: `${dl.title ? shorten(dl.title) : "download"}  ${dl.percent}%`, busy: false };
  }
  return { carry: "", busy: false };
}
