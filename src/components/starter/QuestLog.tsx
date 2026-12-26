import { Download, ListMusic, Music, Wrench, type IconType } from "@/components/icons/blade/icons";
import { useShallow } from "zustand/react/shallow";
import { dismissQuestLog, STARTER_QUESTS, type StarterQuestId, type StarterProgress } from "@/lib/starterProgress";
import { useToolsInstallStore } from "@/store/toolsInstallStore";
import { InkSteps, type InkStep } from "../steps/InkSteps";
import { previewQuestRun, useStepsPreview } from "../steps/stepsPreview";
import { toolsWork } from "../steps/toolsSteps";
import { QUEST_ACTIONS } from "./questActions";
import { QuestProgressLine } from "./QuestInk";

const QUESTS: Record<StarterQuestId, { label: string; Icon: IconType }> = {
  tools: { label: "Tools", Icon: Wrench },
  "first-download": { label: "First download", Icon: Download },
  "music-listen": { label: "Play it in Music", Icon: Music },
  playlist: { label: "Make a playlist", Icon: ListMusic },
};

type Props = {
  done: StarterProgress["done"];
  /** Chip id the panel labels itself by. */
  labelledBy: string;
  onClose: () => void;
  /** The Debugging preview: rows tick themselves off in place instead of going anywhere, and the panel stays open. */
  preview: boolean;
};

export function QuestLog({ done, labelledBy, onClose, preview }: Props) {
  const realTools = useToolsInstallStore(useShallow(toolsWork));
  const previewTools = useStepsPreview(useShallow((s) => toolsWork(s.install)));
  const tools = preview ? previewTools : realTools;
  const count = STARTER_QUESTS.filter((id) => done[id] !== undefined).length;
  const steps: InkStep[] = STARTER_QUESTS.map((id) => ({
    id,
    ...QUESTS[id],
    done: done[id] !== undefined,
    working: id === "tools" ? tools : null,
    run: preview ? () => previewQuestRun(id) : QUEST_ACTIONS[id].run,
    hint: QUEST_ACTIONS[id].hint,
  }));
  return (
    <div className="flex flex-col gap-1 p-3" role="group" aria-labelledby={labelledBy}>
      <div className="flex items-baseline justify-between px-2">
        <p className="text-sm font-semibold text-stone-100">Getting started</p>
        <p className="text-xs tabular-nums text-stone-500">
          {count} of {STARTER_QUESTS.length}
        </p>
      </div>
      <div className="px-2 pb-1 pt-0.5">
        <QuestProgressLine done={count} total={STARTER_QUESTS.length} />
      </div>
      <InkSteps steps={steps} onRan={preview ? undefined : onClose} />
      {preview ? null : (
        <button
          type="button"
          onClick={() => {
            dismissQuestLog();
            onClose();
          }}
          className="mt-1 self-start rounded-lg px-2 py-1 text-sm text-stone-500 transition-colors hover:text-stone-200"
        >
          Hide this
        </button>
      )}
    </div>
  );
}
