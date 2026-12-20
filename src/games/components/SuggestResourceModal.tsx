import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { invoke } from "@tauri-apps/api/core";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Link2, Loader2 } from "lucide-react";
import {
  GUIDE_LIMITS,
  draftFromPreview,
  normalizeGuideUrl,
  submitErrorText,
  tidy,
  validateSuggestion,
  type GuidesIndexEntry,
  type SubmitResult,
  type SuggestDraft,
  type SuggestField,
} from "../lib/guides";
import { motionDuration, overlayFadeTransition, overlayPanelTransition } from "@/lib/overlayMotion";
import { OVERLAY_Z_CLASS } from "@/lib/overlayZIndex";
import { cn } from "@/lib/utils";
import type { GuidesGame } from "./GuidesTab";
import { SiteTile } from "./guides/ResourceCardFace";
import { fetchSitePreview } from "./siteLook";
import { SectionCombo } from "./suggest/SectionCombo";
import { SentBody } from "./suggest/SentBody";
import { Field, OpenModeChoice, TextInput } from "./suggest/SuggestFields";

type Props = {
  open: boolean;
  onClose: () => void;
  game: GuidesGame;
  /** The guides entry this game matched, or null when it has none yet. */
  entry: GuidesIndexEntry | null;
  sections: string[];
  initialSection: string;
};

/** House dialog for sending one site to the guides repo. Nothing leaves the app until Send. */
export function SuggestResourceModal({ open, onClose, ...rest }: Props) {
  const reduce = useReducedMotion();
  return createPortal(
    <AnimatePresence>
      {open ? (
        <div key="suggest-resource" className={cn("fixed inset-0", OVERLAY_Z_CLASS.fullscreen)}>
          <motion.div
            aria-hidden
            className="absolute inset-0 bg-black/65 backdrop-blur-[3px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={motionDuration(reduce, overlayFadeTransition)}
            onMouseDown={onClose}
          />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Suggest a site"
              className="pointer-events-auto flex max-h-full w-full max-w-[600px]"
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
              transition={motionDuration(reduce, overlayPanelTransition)}
            >
              <SuggestPanel onClose={onClose} {...rest} />
            </motion.div>
          </div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}

type Phase = { kind: "edit" } | { kind: "sending" } | { kind: "sent"; pr: string } | { kind: "error"; text: string };

const EMPTY: SuggestDraft = { section: "", url: "", name: "", line: "", open: "glance", credit: "" };
const GROW = { type: "spring", stiffness: 420, damping: 40, mass: 0.9 } as const;

function SuggestPanel({ onClose, game, entry, sections, initialSection }: Omit<Props, "open">) {
  const reduce = useReducedMotion() ?? false;
  const [draft, setDraft] = useState<SuggestDraft>({ ...EMPTY, section: initialSection });
  const [touched, setTouched] = useState<Partial<Record<SuggestField, boolean>>>({});
  const [tried, setTried] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "edit" });
  const [serverField, setServerField] = useState<string | null>(null);
  const [looking, setLooking] = useState(false);
  const urlRef = useRef<HTMLInputElement>(null);
  const comboOpen = useRef(false);
  const auto = useRef({ name: "", line: "" });

  const url = normalizeGuideUrl(draft.url);
  const problems = validateSuggestion(draft);
  if (problems.section && sections.length && !draft.section.trim()) {
    problems.section = "Pick a section, or type a new one.";
  }
  const shown = (f: SuggestField) => (tried || touched[f] ? problems[f] : undefined);
  const set = <K extends keyof SuggestDraft>(k: K, v: SuggestDraft[K]) => {
    setDraft((d) => ({ ...d, [k]: v }));
    if (phase.kind === "error") setPhase({ kind: "edit" });
    if (serverField === k) setServerField(null);
  };
  const blur = (f: SuggestField) => () => setTouched((t) => ({ ...t, [f]: true }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || comboOpen.current) return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  useEffect(() => {
    urlRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!url) {
      setLooking(false);
      return;
    }
    let live = true;
    setLooking(true);
    const t = window.setTimeout(() => {
      fetchSitePreview(url)
        .then((p) => {
          if (!live) return;
          const next = draftFromPreview(p);
          setDraft((d) => ({
            ...d,
            name: !d.name.trim() || d.name === auto.current.name ? next.name : d.name,
            line: !d.line.trim() || d.line === auto.current.line ? next.line : d.line,
          }));
          auto.current = next;
        })
        .catch(() => {})
        .finally(() => {
          if (live) setLooking(false);
        });
    }, 400);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [url]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (phase.kind === "sending" || Object.keys(problems).length || !url) return;
    setPhase({ kind: "sending" });
    const credit = tidy(draft.credit);
    const submission = {
      game: entry
        ? { slug: entry.slug, name: entry.name }
        : {
            name: game.name.slice(0, GUIDE_LIMITS.gameName),
            steamAppId: game.steamAppId,
            msStoreId: game.xboxProductId,
          },
      section: tidy(draft.section),
      url,
      name: tidy(draft.name),
      line: tidy(draft.line),
      open: draft.open,
      credit: credit || undefined,
    };
    try {
      const res = await invoke<SubmitResult>("guides_submit", { submission });
      if (res.ok) setPhase({ kind: "sent", pr: res.pr });
      else {
        setServerField(res.field ?? null);
        setPhase({ kind: "error", text: submitErrorText(res.error, res.field) });
      }
    } catch (err) {
      console.error("guides_submit failed", err);
      setPhase({ kind: "error", text: submitErrorText("network") });
    }
  };

  const again = () => {
    setDraft((d) => ({ ...EMPTY, section: d.section, open: d.open, credit: d.credit }));
    auto.current = { name: "", line: "" };
    setTouched({});
    setTried(false);
    setPhase({ kind: "edit" });
    requestAnimationFrame(() => urlRef.current?.focus());
  };

  const typedBadLink = draft.url.trim() !== "" && !url;
  const gameName = entry?.name ?? game.name;

  if (phase.kind === "sent") {
    return (
      <Shell>
        <SentBody
          pr={phase.pr}
          gameName={gameName}
          resource={{ url: url ?? "", name: tidy(draft.name), line: tidy(draft.line), open: draft.open, credit: tidy(draft.credit) || undefined }}
          onAgain={again}
          onClose={onClose}
        />
      </Shell>
    );
  }

  return (
    <Shell>
      <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
        <div className="group flex h-16 shrink-0 items-center gap-3.5 pl-4 pr-3.5">
          {url ? (
            <SiteTile url={url} name={draft.name} className="h-9 w-9 rounded-[11px]" />
          ) : (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center text-stone-500 transition-colors duration-150 group-focus-within:text-[color:var(--accent)]">
              <Link2 size={20} strokeWidth={2.25} />
            </span>
          )}
          <input
            ref={urlRef}
            type="text"
            value={draft.url}
            onChange={(e) => set("url", e.target.value)}
            onBlur={blur("url")}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
            placeholder="Paste a link to a wiki, map or tool"
            maxLength={GUIDE_LIMITS.url + 40}
            spellCheck={false}
            autoComplete="off"
            inputMode="url"
            aria-label="Link"
            aria-invalid={(typedBadLink && touched.url) || serverField === "url" || undefined}
            className="h-full min-w-0 flex-1 bg-transparent text-[17px] font-semibold text-stone-100 outline-none placeholder:font-medium placeholder:text-stone-600"
          />
          <span className="flex w-5 shrink-0 justify-center text-stone-500">
            {looking ? <Loader2 size={17} className="animate-spin" /> : null}
          </span>
          <button
            type="button"
            tabIndex={-1}
            onClick={onClose}
            data-tooltip="Close"
            className="shrink-0 rounded-[8px] bg-[color:var(--rf-field)] px-2 py-1 text-[11px] font-bold tracking-wide text-stone-400 transition-colors duration-150 hover:bg-[color:var(--rf-field-hover)] hover:text-stone-100"
          >
            Esc
          </button>
        </div>

        <AnimatePresence initial={false}>
          {url ? (
            <motion.div
              key="details"
              className="flex min-h-0 flex-col overflow-hidden"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={reduce ? { duration: 0 } : GROW}
            >
              <div className="rf-scrollbar min-h-0 flex-1 overflow-y-auto border-t border-[color:var(--rf-field)] px-5 pt-5 pb-1">
                <Field label="Name" error={shown("name")} count={[tidy(draft.name).length, GUIDE_LIMITS.name]}>
                  {(id) => (
                    <TextInput
                      id={id}
                      value={draft.name}
                      onChange={(v) => set("name", v)}
                      onBlur={blur("name")}
                      placeholder={looking ? "Reading the page..." : "What the site is called"}
                      max={GUIDE_LIMITS.name}
                      invalid={Boolean(shown("name")) || serverField === "name"}
                    />
                  )}
                </Field>
                <Field
                  label="What's it good for?"
                  error={shown("line")}
                  count={[tidy(draft.line).length, GUIDE_LIMITS.line]}
                >
                  {(id) => (
                    <TextInput
                      id={id}
                      value={draft.line}
                      onChange={(v) => set("line", v)}
                      onBlur={blur("line")}
                      placeholder={looking ? "Reading the page..." : "One short sentence"}
                      multiline
                      max={GUIDE_LIMITS.line}
                      invalid={Boolean(shown("line")) || serverField === "line"}
                    />
                  )}
                </Field>
                <div className="mt-4 grid grid-cols-1 gap-x-3 sm:grid-cols-2 [&>*]:!mt-0">
                  <Field label="Section" error={shown("section") ?? (serverField === "section" ? " " : undefined)}>
                    {(id) => (
                      <SectionCombo
                        id={id}
                        sections={sections}
                        value={draft.section}
                        onChange={(v) => set("section", v)}
                        onBlur={blur("section")}
                        onOpenChange={(o) => (comboOpen.current = o)}
                        invalid={Boolean(shown("section")) || serverField === "section"}
                      />
                    )}
                  </Field>
                  <Field label="Your name" hint="optional" error={shown("credit")}>
                    {(id) => (
                      <TextInput
                        id={id}
                        value={draft.credit}
                        onChange={(v) => set("credit", v)}
                        onBlur={blur("credit")}
                        placeholder="Shown as who suggested it"
                        max={GUIDE_LIMITS.credit}
                        invalid={Boolean(shown("credit")) || serverField === "credit"}
                      />
                    )}
                  </Field>
                </div>
                <Field label="When someone clicks it">
                  <OpenModeChoice value={draft.open} onChange={(v) => set("open", v)} />
                </Field>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {url ? (
          <footer className="flex shrink-0 items-center gap-4 px-5 pt-4 pb-5">
            <p
              role={phase.kind === "error" ? "alert" : undefined}
              className={cn(
                "min-w-0 flex-1 text-[12px] font-medium leading-snug",
                phase.kind === "error" ? "text-[#ff9a8f]" : "text-stone-500",
              )}
            >
              {phase.kind === "error"
                ? phase.text
                : `Someone checks every suggestion before it shows up in ${gameName} guides for everyone.`}
            </p>
            <button
              type="submit"
              disabled={phase.kind === "sending"}
              className="flex h-11 shrink-0 items-center gap-2 rounded-[12px] bg-[color:var(--accent)] px-5 text-[14px] font-bold text-[color:var(--rf-on-accent)] transition-[filter,transform] duration-150 hover:brightness-110 active:scale-[0.97] disabled:cursor-default disabled:opacity-70"
            >
              {phase.kind === "sending" ? <Loader2 size={16} className="animate-spin" /> : null}
              {phase.kind === "sending" ? "Sending" : "Send suggestion"}
            </button>
          </footer>
        ) : (
          <p
            className={cn(
              "px-5 pb-4 -mt-1 text-[12px] font-medium",
              typedBadLink && touched.url ? "text-[#ff9a8f]" : "text-stone-500",
            )}
          >
            {typedBadLink && touched.url
              ? "That doesn't look like a public https link."
              : `Suggesting for ${gameName}. Paste a link and the name and description fill in for you.`}
          </p>
        )}
      </form>
    </Shell>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="rf-dialog-rim flex max-h-full w-full flex-col shadow-dialog">
      <div className="rf-dialog-well flex min-h-0 flex-1 flex-col overflow-hidden">
        {children}
      </div>
    </div>
  );
}
