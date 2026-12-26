import type { ButtonHTMLAttributes, ReactNode } from "react";
import { X } from "@/components/icons/blade/icons";
import { cn } from "@/lib/utils";
import { SettingItem } from "./settingsChrome";

type SettingsButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { danger?: boolean };

export function SettingsButton({ danger, className, type = "button", ...rest }: SettingsButtonProps) {
  return (
    <button
      type={type}
      className={cn("rf-settings-btn", danger && "rf-settings-btn--danger", className)}
      {...rest}
    />
  );
}

/** The X in the corner of settings dialogs and the Settings header. */
export function SettingsCloseButton({ className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label="Close"
      className={cn("rounded-lg p-1.5 text-stone-500 transition-colors hover:text-stone-200", className)}
      {...rest}
    >
      <X size={18} />
    </button>
  );
}

export type SettingsButtonAction = readonly [label: ReactNode, run: () => void];

/** Several row actions side by side, sharing one disabled state. */
export function SettingsButtonGroup({
  actions,
  disabled,
}: {
  actions: readonly SettingsButtonAction[];
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center gap-2">
      {actions.map(([label, run], i) => (
        <SettingsButton key={i} disabled={disabled} onClick={() => run()}>
          {label}
        </SettingsButton>
      ))}
    </div>
  );
}

export type SettingsActionRowProps = {
  title: string;
  description: string;
  keywords?: string;
  icon?: ReactNode;
  active?: boolean;
  action: ReactNode;
  onAction: () => void;
  disabled?: boolean;
  danger?: boolean;
};

/** A settings row whose control is one button. */
export function SettingsActionRow({ action, onAction, disabled, danger, ...row }: SettingsActionRowProps) {
  return (
    <SettingItem
      {...row}
      control={
        <SettingsButton danger={danger} disabled={disabled} onClick={() => onAction()}>
          {action}
        </SettingsButton>
      }
    />
  );
}
