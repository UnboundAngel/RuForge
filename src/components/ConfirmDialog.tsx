import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { localImageSrc, localThumbSrc } from "@/lib/localImageSrc";
import { Music } from "lucide-react";
import { Switch } from "./ui/Switch";
import { OVERLAY_Z_CLASS } from "../lib/overlayZIndex";
import {
  MusicModalBtn,
  SettingsModalBtnDanger,
  SettingsModalBtnPrimary,
  SettingsModalBtnSecondary,
  SettingsModalShell,
  SettingsModalSurface,
} from "./settings/SettingsModalShell";

/** The thing the question is about, shown as proof under the message. */
export type ConfirmDialogItem = {
  /** Local image path; app theme shows a 16:9 thumb, music a square cover. */
  preview?: string | null;
  title?: string;
  /** Short secondary fact, e.g. file size or track count. */
  detail?: string;
};

export type ConfirmDialogOptions = {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  item?: ConfirmDialogItem;
  /** `danger` paints the confirm red (deletes); `accent` is the plain primary. Default `danger`. */
  tone?: "danger" | "accent";
  /** Music mode: black and white panel, pill buttons, square cover row. */
  theme?: "app" | "music";
  /** Adds a switch with this label; read it through `askConfirmOptOut`. */
  optOutLabel?: string;
  /** Substrings of `message` to bold, e.g. the names of the things involved. */
  emphasis?: string[];
};

type PendingConfirm = ConfirmDialogOptions & {
  resolve: (approved: boolean, optedOut: boolean) => void;
};

let setPendingHost: ((pending: PendingConfirm) => void) | null = null;

/** Promise resolves `true` on confirm, `false` on cancel or if host is not mounted. */
export function askConfirm(options: ConfirmDialogOptions): Promise<boolean> {
  const host = setPendingHost;
  if (!host) {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    host({ ...options, resolve });
  });
}

/** `askConfirm` plus the state of its "don't ask again" box, which only counts on confirm. */
export function askConfirmOptOut(
  options: ConfirmDialogOptions & { optOutLabel: string },
): Promise<{ approved: boolean; optedOut: boolean }> {
  const host = setPendingHost;
  if (!host) return Promise.resolve({ approved: false, optedOut: false });
  return new Promise((resolve) => {
    host({ ...options, resolve: (approved, optedOut) => resolve({ approved, optedOut: approved && optedOut }) });
  });
}

/** Mount once near the app root (e.g. `App.tsx`). Portaled to `document.body`. */
export function ConfirmDialogHost() {
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const [open, setOpen] = useState(false);
  const [optedOut, setOptedOut] = useState(false);
  const optedOutRef = useRef(false);
  optedOutRef.current = optedOut;
  const closingRef = useRef(false);
  const settledRef = useRef(false);

  const takeIncoming = useCallback((next: PendingConfirm) => {
    setPending((cur) => {
      if (cur && !settledRef.current) cur.resolve(false, false);
      return next;
    });
    setOptedOut(false);
    settledRef.current = false;
    closingRef.current = false;
    setOpen(true);
  }, []);

  setPendingHost = takeIncoming;
  useEffect(() => {
    setPendingHost = takeIncoming;
    return () => {
      if (setPendingHost === takeIncoming) setPendingHost = null;
    };
  }, [takeIncoming]);

  const settle = useCallback((approved: boolean) => {
    if (settledRef.current) return;
    settledRef.current = true;
    closingRef.current = true;
    setPending((current) => {
      if (current) current.resolve(approved, optedOutRef.current);
      return current;
    });
    setOpen(false);
  }, []);

  const onConfirm = useCallback(() => settle(true), [settle]);
  const onCancel = useCallback(() => settle(false), [settle]);
  const music = pending?.theme === "music";
  const ConfirmBtn = pending?.tone === "accent" ? SettingsModalBtnPrimary : SettingsModalBtnDanger;

  return createPortal(
    <SettingsModalShell
      open={open && pending !== null}
      onClose={onCancel}
      onExitComplete={() => {
        if (!closingRef.current) return;
        closingRef.current = false;
        setPending(null);
      }}
      titleId="rf-confirm-title"
      title={pending?.title ?? ""}
      description={pending ? <Emphasized text={pending.message} words={pending.emphasis} music={music} /> : null}
      eyebrow={null}
      zIndexClass={OVERLAY_Z_CLASS.confirm}
      maxWidthClass="max-w-md"
      theme={music ? "music" : "app"}
      bodyClassName={music ? "py-3" : undefined}
      footerClassName={music ? "pt-1" : undefined}
      footer={
        pending && music ? (
          <>
            <MusicModalBtn onClick={onCancel}>{pending.cancelLabel ?? "Cancel"}</MusicModalBtn>
            <MusicModalBtn variant="primary" onClick={onConfirm}>
              {pending.confirmLabel ?? "Confirm"}
            </MusicModalBtn>
          </>
        ) : pending ? (
          <>
            <SettingsModalBtnSecondary onClick={onCancel}>
              {pending.cancelLabel ?? "Cancel"}
            </SettingsModalBtnSecondary>
            <ConfirmBtn onClick={onConfirm}>{pending.confirmLabel ?? "Confirm"}</ConfirmBtn>
          </>
        ) : null
      }
    >
      {pending?.item ? (
        music ? <MusicConfirmItem item={pending.item} /> : <AppConfirmItem item={pending.item} />
      ) : null}
      {pending?.optOutLabel ? (
        <OptOutRow label={pending.optOutLabel} checked={optedOut} onChange={setOptedOut} music={music} />
      ) : null}
    </SettingsModalShell>,
    document.body,
  );
}

function AppConfirmItem({ item }: { item: ConfirmDialogItem }) {
  const meta = [item.detail, item.title].filter(Boolean).join(" • ");
  return (
    <div className="space-y-3">
      {item.preview ? (
        <div className="relative aspect-video w-full overflow-hidden rounded-[var(--radius-input)] bg-[color:var(--rf-well)]">
          <img
            src={localImageSrc(item.preview)}
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-40 blur-2xl scale-110"
            aria-hidden
          />
          <img src={localImageSrc(item.preview)} alt="" className="relative h-full w-full object-cover" />
        </div>
      ) : null}
      {meta ? (
        <SettingsModalSurface>
          <p className="text-[11px] text-stone-500">{meta}</p>
        </SettingsModalSurface>
      ) : null}
    </div>
  );
}

function Emphasized({ text, words, music }: { text: string; words?: string[]; music: boolean }) {
  const list = words?.filter(Boolean) ?? [];
  if (list.length === 0) return <>{text}</>;
  const escaped = list.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).sort((a, b) => b.length - a.length);
  const strong = music ? "font-semibold text-white" : "font-semibold text-stone-200";
  return (
    <>
      {text.split(new RegExp(`(${escaped.join("|")})`)).map((part, i) =>
        list.includes(part) ? (
          <strong key={i} className={strong}>
            {part}
          </strong>
        ) : (
          part
        ),
      )}
    </>
  );
}

export function MusicConfirmItem({ item }: { item: ConfirmDialogItem }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-white/[0.06] p-2">
      <div className="h-12 w-12 shrink-0 overflow-hidden rounded-md bg-white/[0.08]">
        {item.preview ? (
          <img src={localThumbSrc(item.preview)} alt="" className="h-full w-full object-cover" />
        ) : (
          <Music className="m-auto h-full w-6 text-white/40" aria-hidden />
        )}
      </div>
      <div className="min-w-0 flex-1">
        {item.title ? <p className="truncate text-sm font-semibold text-white">{item.title}</p> : null}
        {item.detail ? <p className="mt-0.5 text-xs text-white/60">{item.detail}</p> : null}
      </div>
    </div>
  );
}

function OptOutRow({ label, checked, onChange, music }: { label: string; checked: boolean; onChange: (v: boolean) => void; music: boolean }) {
  return (
    <label
      className={`mt-3 flex cursor-pointer items-center justify-between gap-3 px-1 text-[13px] ${music ? "text-white/70" : "text-stone-400"}`}
    >
      {label}
      <Switch size="sm" label={label} checked={checked} onChange={onChange} />
    </label>
  );
}
