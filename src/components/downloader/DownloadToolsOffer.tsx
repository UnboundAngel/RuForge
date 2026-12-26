import { Link2 } from "@/components/icons/blade/icons";

import { installTools } from "@/lib/toolsInstallFlow";
import { useToolsInstallStore } from "@/store/toolsInstallStore";
import { InkSteps } from "../steps/InkSteps";
import { toolSteps } from "../steps/toolsSteps";
import { FadePresence } from "../motion/PageSwap";
import { SettingsModalBtnPrimary } from "../settings/SettingsModalShell";

/** Download tab without ffmpeg and yt-dlp: the steps between here and a first download, and the one button that does them. */
export function DownloadToolsOffer({ show }: { show: boolean }) {
  const s = useToolsInstallStore();
  const idle = s.phase === "idle" || s.phase === "error";
  const sizeMb = s.status ? Math.max(1, Math.round(s.status.downloadBytes / (1024 * 1024))) : null;
  const steps = [...toolSteps(s), { id: "paste", label: "Paste a link", Icon: Link2, done: false }];

  return (
    <FadePresence show={show} className="mx-auto flex w-full max-w-sm flex-col gap-7 py-10">
      <div className="space-y-2 px-3">
        <p className="font-display text-2xl font-bold tracking-tight text-stone-100">two things before your first download</p>
        <p className="text-sm font-medium text-stone-500">
          One time{sizeMb ? `, about ${sizeMb} MB` : ""}. RuForge gets them for you.
        </p>
      </div>
      <InkSteps steps={steps} size="page" />
      <div className="flex flex-col items-start gap-3 px-3">
        {s.phase === "error" && s.error ? <p className="text-sm text-stone-400">{s.error.split("\n")[0]}</p> : null}
        {idle ? (
          <SettingsModalBtnPrimary onClick={() => void installTools()}>
            {s.phase === "error" ? "Try again" : "Get both"}
          </SettingsModalBtnPrimary>
        ) : null}
      </div>
    </FadePresence>
  );
}
