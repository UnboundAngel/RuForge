import type { CSSProperties, ReactNode } from "react";
import { ACCENT_PRESETS } from "@/lib/accentColorMath";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { workingAction, type SetupRowState } from "./welcomeSetupState";
import { toolsFailureView } from "./welcomeToolsFailure";
import { SideQuest } from "./WelcomeSideQuest";

export type QuestState = "waiting" | "on" | "gone";

/** Six of the Settings presets, the two closest to a neighbour left out, so they fit one row beside the button. */
const SWATCHES = ACCENT_PRESETS.filter((hex) => hex !== "#8FA8D8" && hex !== "#E8D5C4");

/**
 * The quest panel. No heading: the stop's name on the map already says what this is, so the panel opens
 * on one line of why. `body` is left off when the children bring their own copy; `details` hovers on it.
 */
export function Quest({ index, state, body, error, details, wide, children }: {
  index: number;
  state: QuestState;
  body?: string;
  error?: boolean;
  details?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className="rf-welcome-quest"
      data-state={state}
      data-i={index}
      data-wide={wide || undefined}
      inert={state !== "on"}
    >
      <div className="rf-welcome-quest-in">
        {body ? (
          <p data-error={error ? "" : undefined} data-tooltip={details}>
            {body}
          </p>
        ) : null}
        {children}
      </div>
    </div>
  );
}

function toolsBody(tools: SetupRowState, codec: SetupRowState | null, downloadMb: number | null, stalled: boolean): string {
  if (tools.kind === "ready") {
    return codec?.kind === "working" ? "Tools are in. The codec pack finishes on its own" : "Already here, so this one's done";
  }
  if (tools.kind === "working") return stalled ? "Still going, your connection's just slow" : "Grabbing them, about a minute";
  return `RuForge downloads with yt-dlp and ffmpeg. Free${downloadMb ? `, ${downloadMb}\u00a0MB` : ""}, one time`;
}

function primaryLabel(tools: SetupRowState, codec: SetupRowState | null): string {
  if (tools.kind === "working") return workingAction(tools);
  if (tools.kind === "ready") return codec?.kind === "working" ? "Codec pack" : "Next";
  return tools.kind === "error" ? "Try again" : "Download tools";
}

type ToolsFailure = ReturnType<typeof toolsFailureView>;

function secondLabel(busy: boolean, failure: ToolsFailure | null, tools: SetupRowState): string | null {
  if (busy) return "Keep going";
  if (failure) return failure.laterLabel;
  return tools.kind === "ready" ? null : "Later";
}

export function ToolsQuest(props: {
  state: QuestState;
  tools: SetupRowState;
  codec: SetupRowState | null;
  downloadMb: number | null;
  wantCodec: boolean;
  failures: number;
  offline: boolean;
  stalled: boolean;
  onWantCodec: (next: boolean) => void;
  onDownload: () => void;
  onNext: () => void;
  onKeepGoing: () => void;
  onLater: () => void;
}) {
  const { tools, codec } = props;
  const offerCodec = codec != null && codec.kind !== "ready";
  const failure = tools.kind === "error" ? toolsFailureView(tools.message, props.failures, props.offline) : null;
  const busy = tools.kind === "working" || (tools.kind === "ready" && codec?.kind === "working");
  const second = secondLabel(busy, failure, tools);
  return (
    <Quest
      index={0}
      state={props.state}
      body={failure ? failure.text : toolsBody(tools, codec, props.downloadMb, props.stalled)}
      error={failure != null}
      details={failure?.details}
    >
      <div className="rf-welcome-row">
        <button
          type="button"
          className="rf-welcome-btn rf-welcome-btn--primary"
          disabled={busy}
          onClick={tools.kind === "ready" ? props.onNext : props.onDownload}
        >
          {primaryLabel(tools, codec)}
        </button>
        {second ? (
          <button
            type="button"
            className="rf-welcome-btn rf-welcome-btn--quiet"
            onClick={busy ? props.onKeepGoing : props.onLater}
          >
            {second}
          </button>
        ) : null}
        {offerCodec ? (
          <SideQuest
            label="Codec pack"
            tooltip="Side quest: plays every format"
            checked={props.wantCodec}
            onChange={props.onWantCodec}
            disabled={codec.kind === "working"}
          />
        ) : null}
      </div>
    </Quest>
  );
}

/** The ink reward: six swatches that recolour the welcome live. */
export function InkSwatches() {
  const accent = useRuforgeStore((s) => s.settings.accentColor);
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
  return (
    <div className="rf-welcome-swatches">
      {SWATCHES.map((hex) => (
        <button
          key={hex}
          type="button"
          aria-label={`Accent ${hex}`}
          aria-pressed={accent.toUpperCase() === hex}
          className="rf-welcome-swatch"
          style={{ "--rf-welcome-c": hex } as CSSProperties}
          onClick={() => void updateSetting("accentColor", hex)}
        />
      ))}
    </div>
  );
}
