import { useEffect, useRef, useState } from "react";
import { Check, ClipboardCopy } from "@/components/icons/blade/icons";
import { useShallow } from "zustand/react/shallow";
import { noteOnboardingEvent } from "@/lib/onboardingConditions";
import { cn } from "@/lib/utils";
import { useAutoClear } from "@/hooks/useAutoClear";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { IMPORT_PROMPT, importPromptFor } from "@/playlistImport/importPrompt";
import { parseImport } from "@/playlistImport/parseImport";
import {
  closePlaylistImport,
  importTargetSongs,
  startPlaylistImport,
  useImportTargetTitle,
} from "@/playlistImport/importSession";
import { useImportSession } from "@/playlistImport/importSessionStore";
import { MusicModalBtn } from "@/components/settings/SettingsModalShell";
import { useMusicLibraryTracks } from "./useMusicPlaylists";

const FIELD =
  "w-full rounded-xl border border-transparent bg-white/[0.06] px-3.5 text-sm text-white placeholder:text-white/40 outline-none transition-colors hover:bg-white/[0.08] focus:border-white/[0.16] focus:bg-white/[0.1] caret-[#ff0033]";

const PASTE_FORM = "rf-music-import-paste";

export function PasteStep() {
  const { text, error, targetId } = useImportSession(
    useShallow((s) => ({ text: s.draft, error: s.draftError, targetId: s.targetId })),
  );
  const targetTitle = useImportTargetTitle();
  const library = useMusicLibraryTracks();
  const [copied, setCopied] = useState(false);
  useAutoClear(copied, setCopied, false, 1800);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const t = window.setTimeout(() => areaRef.current?.focus(), 30);
    return () => window.clearTimeout(t);
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(targetId ? importPromptFor(importTargetSongs(targetId)) : IMPORT_PROMPT);
      noteOnboardingEvent("import-prompt-copied");
      setCopied(true);
    } catch {
      useRuforgeStore.getState().notify("Couldn't copy the prompt", "error");
    }
  };

  const submit = () => {
    if (!text.trim()) return;
    const r = parseImport(text);
    if (!r.ok) {
      useImportSession.setState({ draftError: r.error });
      return;
    }
    useImportSession.setState({ draftError: null });
    void startPlaylistImport(r.value, library);
  };

  return (
    <form
      id={PASTE_FORM}
      data-music-mode="true"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex flex-col gap-4"
    >
      <ol className="flex flex-col gap-2.5 text-[13px] leading-relaxed text-white/70">
        <li className="flex gap-3">
          <StepNumber n={1} />
          <span className="min-w-0 flex-1">
            {targetTitle
              ? "Copy the prompt and send it to any chatbot (ChatGPT, Claude, Gemini) with screenshots of the songs to add. The prompt lists what this playlist already has, so those get left out."
              : "Copy the prompt and send it to any chatbot (ChatGPT, Claude, Gemini) with screenshots of your playlist."}
          </span>
        </li>
        <li className="flex gap-3">
          <StepNumber n={2} />
          <span className="min-w-0 flex-1">
            {targetTitle
              ? `Paste the whole reply below. RuForge finds each song for you to check, then adds them to “${targetTitle}”.`
              : "Paste the whole reply below. RuForge finds each song for you to check before anything downloads."}
          </span>
        </li>
      </ol>
      <button
        type="button"
        onClick={() => void copy()}
        className="flex h-9 w-fit items-center gap-2 rounded-full bg-white/[0.08] px-4 text-[13px] font-bold text-white transition-[background-color,transform] hover:bg-white/[0.12] active:scale-[0.97]"
      >
        {copied ? <Check size={15} className="text-emerald-400" /> : <ClipboardCopy size={15} />}
        {copied ? "Copied" : "Copy prompt"}
      </button>
      <textarea
        ref={areaRef}
        value={text}
        onChange={(e) => useImportSession.setState({ draft: e.target.value, draftError: null })}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            submit();
          }
        }}
        spellCheck={false}
        placeholder="Paste the chatbot's reply"
        aria-label="Chatbot reply"
        className={cn(FIELD, "h-48 resize-none py-3 font-mono text-[12px] leading-relaxed rf-scrollbar")}
      />
      {error ? (
        <p role="alert" className="-mt-2 text-[13px] text-[#ff5c7a]">
          {error}
        </p>
      ) : null}
    </form>
  );
}

function StepNumber({ n }: { n: number }) {
  return (
    <span className="flex h-5 w-5 shrink-0 translate-y-px items-center justify-center rounded-full bg-white/[0.08] text-[11px] font-bold text-white">
      {n}
    </span>
  );
}

export function PasteFooter() {
  const empty = useImportSession((s) => !s.draft.trim());
  return (
    <>
      <MusicModalBtn onClick={closePlaylistImport}>Cancel</MusicModalBtn>
      <MusicModalBtn variant="primary" type="submit" form={PASTE_FORM} disabled={empty}>
        Continue
      </MusicModalBtn>
    </>
  );
}
