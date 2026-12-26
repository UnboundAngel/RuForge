import { FoldFace } from "./FoldFace";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { IconType } from "@/components/icons/blade/icons";
import { OVERLAY_Z_CLASS } from "../../lib/overlayZIndex";
import {
  exitTransition,
  motionDuration,
  overlayFadeTransition,
  overlayPanelTransition,
} from "../../lib/overlayMotion";
import { cn } from "../../lib/utils";
import { useModalFold, type FoldTarget } from "./modalFold";
import { SettingsCloseButton } from "./SettingsButton";

type SettingsModalShellProps = {
  open: boolean;
  onClose: () => void;
  titleId: string;
  title: string;
  description?: ReactNode;
  /** Uppercase label above title; omit or null to hide. Default: Settings */
  eyebrow?: string | null;
  icon?: IconType;
  children: ReactNode;
  footer?: ReactNode;
  /** z-index tier; default matches legacy settings modals in `OVERLAY_Z_CLASS`. */
  zIndexClass?: string;
  maxWidthClass?: string;
  maxHeightClass?: string;
  /** When true, backdrop and close button do not dismiss (e.g. while a job runs). */
  disableDismiss?: boolean;
  onExitComplete?: () => void;
  /** `music` swaps the warm app palette for Music mode's black and white. Portaled outside `[data-music-mode]`, so colors are literal. */
  theme?: "app" | "music";
  /** Extra classes on the scrolling body, e.g. `pt-0` so a sticky header can sit flush at the top. */
  bodyClassName?: string;
  footerClassName?: string;
  /** Height of a sticky header at the top of the body, so the scrollbar track starts below it. */
  bodyScrollInsetTop?: number;
  /** `fade` opens in place with opacity only: no slide or scale, so text never re-snaps when the motion ends. */
  entrance?: "rise" | "fade";
  titleClassName?: string;
  /** Painted behind the header and body inside the panel, e.g. a seasonal backdrop. */
  decor?: ReactNode;
  /** Viewport rect the dialog shrinks into while staying mounted (scroll and state kept); null expands it back. */
  collapseTo?: FoldTarget | null;
  /** Painted under the content at the `collapseTo` rect; fades in as the dialog folds so the shrinking body is never empty. */
  foldFace?: ReactNode;
  /** Click outside the panel; the X and `onClose` stay the full close. */
  onBackdrop?: () => void;
};

const SHELL_THEME = {
  app: {
    panel: "rf-dialog-rim",
    title: "text-stone-100",
    muted: "text-stone-500",
    close: "",
    dim: "bg-black/65",
    pad: "sm:p-6",
  },
  music: {
    panel: "bg-[#181818] rounded-2xl",
    title: "text-white text-lg font-bold",
    muted: "text-white/60",
    close: "text-white/50 hover:text-white hover:bg-white/[0.08] rounded-full",
    dim: "bg-black/80",
    pad: "",
  },
} as const;

export function SettingsModalShell({
  open,
  onClose,
  titleId,
  title,
  description,
  eyebrow = "Settings",
  icon: Icon,
  children,
  footer,
  zIndexClass = OVERLAY_Z_CLASS.settings,
  maxWidthClass = "max-w-lg",
  maxHeightClass = "max-h-[min(85vh,720px)]",
  disableDismiss = false,
  onExitComplete,
  theme = "app",
  bodyClassName,
  footerClassName,
  bodyScrollInsetTop,
  entrance = "rise",
  titleClassName,
  decor,
  collapseTo = null,
  foldFace,
  onBackdrop,
}: SettingsModalShellProps) {
  const t = SHELL_THEME[theme];
  /** App dialogs all wear the Settings bezel: rim around a well. Music stays flat like Spotify. */
  const rim = theme === "app";
  const reduceMotion = useReducedMotion();
  const fade = motionDuration(reduceMotion, overlayFadeTransition);
  const fadeOut = exitTransition(reduceMotion, overlayFadeTransition);
  const panelOut = exitTransition(reduceMotion, overlayPanelTransition);
  const [dismissReady, setDismissReady] = useState(false);

  useEffect(() => {
    if (!open) setDismissReady(false);
  }, [open]);

  const tryClose = () => {
    if (!disableDismiss) onClose();
  };

  const fold = useModalFold(open, collapseTo, rim ? 24 : 16, entrance);

  const overlay = (
    <AnimatePresence onExitComplete={onExitComplete}>
      {open ? (
        <motion.div
          key={titleId}
          className={cn(
            "fixed inset-0 flex items-center justify-center p-4",
            zIndexClass,
            t.pad,
            fold.folded && "pointer-events-none",
          )}
          role="presentation"
          inert={fold.folded || undefined}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: fadeOut }}
          transition={fade}
          onAnimationComplete={() => setDismissReady(true)}
        >
          {/* Only the dim fades on fold; the container keeps opacity 1 so the shrinking panel stays solid. */}
          <motion.div
            className={`pointer-events-none absolute inset-0 ${t.dim}`}
            initial={false}
            animate={fold.backdropAnimate}
            transition={fold.backdropTransition}
          />
          <button
            type="button"
            className={cn(
              "absolute inset-0 cursor-default",
              !dismissReady && "pointer-events-none",
            )}
            aria-label="Close dialog"
            onClick={onBackdrop ?? tryClose}
            disabled={disableDismiss}
          />
          <motion.div
            ref={fold.panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            data-music-mode={theme === "music" ? "true" : undefined}
            className={cn(
              "relative flex w-full flex-col overflow-hidden shadow-dialog",
              maxWidthClass,
              maxHeightClass,
              t.panel,
            )}
            onClick={(e) => e.stopPropagation()}
            initial={fold.panelInitial}
            animate={fold.panelAnimate}
            exit={
              entrance === "rise"
                ? { opacity: 0, y: 8, scaleX: 0.98, scaleY: 0.98, transition: panelOut }
                : { opacity: 0, transition: panelOut }
            }
            transition={fold.panelTransition}
          >
            <FoldFace fold={fold}>{foldFace}</FoldFace>
            <motion.div
              animate={fold.contentAnimate}
              transition={fold.contentTransition}
              className={cn(
                "flex min-h-0 flex-1 flex-col",
                rim && "rf-dialog-well overflow-hidden",
                (decor ?? foldFace) != null && "relative isolate",
              )}
            >
              {decor != null ? (
                <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden>
                  {decor}
                </div>
              ) : null}
              <header className="shrink-0 space-y-2 px-6 pb-1 pt-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-2">
                    {Icon ? (
                      <Icon
                        size={16}
                        className="text-[color:var(--accent)]"
                        aria-hidden
                      />
                    ) : null}
                    {eyebrow ? (
                      <p className={cn("text-[10px] font-semibold uppercase tracking-[0.14em]", t.muted)}>
                        {eyebrow}
                      </p>
                    ) : null}
                    <h2
                      id={titleId}
                      className={cn("text-base font-semibold leading-snug", t.title, titleClassName)}
                    >
                      {title}
                    </h2>
                  </div>
                  <SettingsCloseButton
                    onClick={tryClose}
                    disabled={disableDismiss}
                    className={cn("shrink-0 disabled:invisible", t.close)}
                  />
                </div>
                {description ? (
                  <p className={cn("max-w-prose leading-relaxed", theme === "music" ? "text-[13px]" : "text-[12px]", t.muted)}>
                    {description}
                  </p>
                ) : null}
              </header>

              <div
                className={cn("min-h-0 flex-1 overflow-y-auto px-6 py-4 rf-scrollbar", bodyClassName)}
                data-rf-scrollbar-inset-top={bodyScrollInsetTop}
              >
                {children}
              </div>

              {footer ? (
                <footer className={cn("shrink-0 flex flex-wrap items-center justify-end gap-2 px-6 pb-6 pt-2", footerClassName)}>
                  {footer}
                </footer>
              ) : null}
            </motion.div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );

  if (typeof document === "undefined") return null;
  return createPortal(overlay, document.body);
}

export function SettingsModalSurface({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-[var(--radius-input)] bg-[color:var(--rf-field)] px-4 py-3 ${className}`}
    >
      {children}
    </div>
  );
}

export function SettingsModalEyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-stone-500">
      {children}
    </p>
  );
}

const btnBase =
  "inline-flex items-center justify-center px-5 py-2.5 text-[10px] font-black uppercase tracking-[0.2em] transition-[color,transform,opacity] duration-200 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40";

export function SettingsModalBtnSecondary({
  children,
  onClick,
  disabled,
  className = "",
  type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  type?: "button" | "submit";
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`${btnBase} text-stone-500 hover:text-stone-200 ${className}`}
    >
      {children}
    </button>
  );
}

export function SettingsModalBtnGhost({
  children,
  onClick,
  disabled,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`${btnBase} text-[color:var(--accent)] hover:brightness-110 ${className}`}
    >
      {children}
    </button>
  );
}

export function SettingsModalBtnPrimary({
  children,
  onClick,
  disabled,
  className = "",
  autoFocus,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  autoFocus?: boolean;
}) {
  return (
    <button
      type="button"
      autoFocus={autoFocus}
      disabled={disabled}
      onClick={onClick}
      className={`${btnBase} rounded-[var(--radius-input)] bg-[color:var(--accent)] text-[color:var(--rf-on-accent)] hover:brightness-105 ${className}`}
    >
      {children}
    </button>
  );
}

/** Destructive primary: deletes and anything else that cannot be taken back with one click. */
export function SettingsModalBtnDanger({
  children,
  onClick,
  disabled,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`${btnBase} rounded-[var(--radius-input)] bg-red-500/90 text-stone-100 hover:brightness-110 ${className}`}
    >
      {children}
    </button>
  );
}

const MUSIC_BTN = {
  primary:
    "h-10 rounded-full bg-[#ff0033] px-6 text-sm font-bold text-white transition-[filter,transform] hover:brightness-110 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40",
  secondary:
    "h-10 rounded-full px-5 text-sm font-bold text-white/70 transition-colors hover:bg-white/[0.06] hover:text-white",
} as const;

/** Footer buttons for `theme="music"` dialogs: Spotify's red pill and a quiet text pill. */
export function MusicModalBtn({
  variant = "secondary",
  children,
  onClick,
  disabled,
  type = "button",
  form,
  className,
}: {
  variant?: keyof typeof MUSIC_BTN;
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
  form?: string;
  className?: string;
}) {
  return (
    <button
      type={type}
      form={form}
      disabled={disabled}
      onClick={onClick}
      className={cn(MUSIC_BTN[variant], className)}
    >
      {children}
    </button>
  );
}

export function SettingsModalTextInput({
  value,
  onChange,
  placeholder,
  disabled,
  id,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  autoFocus?: boolean;
}) {
  return (
    <input
      id={id}
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      disabled={disabled}
      autoFocus={autoFocus}
      className="w-full rounded-xl bg-[color:var(--rf-field)] px-4 py-3.5 text-[15px] font-medium text-stone-100 outline-none placeholder:text-stone-600 placeholder:font-normal focus:bg-[color:var(--rf-field-raised)] transition-colors disabled:opacity-50"
    />
  );
}
