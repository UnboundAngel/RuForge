import { invoke } from "@tauri-apps/api/core";
import { ArrowUpRight, FileText, FolderOpen, Loader2, RotateCcw, Wrench } from "@/components/icons/blade/icons";
import type { ReactNode } from "react";
import { askConfirm } from "@/components/confirmApi";
import { installTools } from "@/lib/toolsInstallFlow";
import { cn } from "@/lib/utils";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useToolsInstallStore } from "@/store/toolsInstallStore";
import { DEFAULT_SETTINGS } from "@/store/types";
import { PillButton, SectionLabel } from "./SystemCenterParts";
import { applySettingsAndReload, formatBytes, openAppFolder, useInvoked } from "./systemCenterData";

type SettingsBackup = { day: number; bytes: number };

const DAY_MS = 86_400_000;

function backupLabel(day: number): string {
  return new Date(day * DAY_MS).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

/** One fix per card: the symptom as the title, what the button does, then what it never touches. */
function FixCard({ title, does, keeps, children }: { title: string; does: string; keeps: string; children: ReactNode }) {
  return (
    <div className="flex flex-col rounded-[20px] bg-[color:var(--rf-field)] p-5">
      <p className="font-display text-[19px] font-semibold leading-snug tracking-tight text-stone-50">{title}</p>
      <p className="mt-2 text-[12.5px] leading-relaxed text-stone-300">{does}</p>
      <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-500">Stays as it is</p>
      <p className="mt-1 text-[12px] leading-relaxed text-stone-400">{keeps}</p>
      <div className="mt-auto pt-5">{children}</div>
    </div>
  );
}

function WideButton({ children, onClick, disabled, danger }: { children: ReactNode; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-[12.5px] font-semibold transition-[background-color,filter,transform] duration-150 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45",
        danger
          ? "bg-red-500/90 text-white hover:bg-red-500"
          : "bg-[color:var(--accent)] text-[color:var(--rf-on-accent)] hover:brightness-105",
      )}
    >
      {children}
    </button>
  );
}

function backupAge(day: number): string {
  const now = new Date();
  const ago = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS - day;
  if (ago <= 0) return "Today";
  if (ago === 1) return "Yesterday";
  return `${ago} days ago`;
}

function BackupRow({ b, onRestore }: { b: SettingsBackup; onRestore: (b: SettingsBackup) => void }) {
  return (
    <li className="flex h-11 items-center gap-3 rounded-[14px] pl-4 pr-2 transition-colors duration-150 hover:bg-[color:var(--rf-field)]">
      <span className="flex-1 text-[13px] text-stone-300">{backupLabel(b.day)}</span>
      <span className="text-[12px] tabular-nums text-stone-500">{formatBytes(b.bytes)}</span>
      <PillButton onClick={() => onRestore(b)}>Restore</PillButton>
    </li>
  );
}

/** The newest backup leads in its own block; the rest sit under it as a quiet list. */
function BackupList({ backups, onRestore }: { backups: SettingsBackup[] | null; onRestore: (b: SettingsBackup) => void }) {
  if (backups == null) return <p className="px-1 text-[12.5px] text-stone-500">Looking for backups</p>;
  if (backups.length === 0) {
    return <p className="px-1 text-[12.5px] text-stone-500">No backups yet. RuForge saves one each day you change a setting.</p>;
  }
  const [newest, ...older] = backups;
  return (
    <div>
      <div className="flex items-center gap-4 rounded-[20px] bg-[color:var(--rf-field)] py-4 pl-5 pr-3">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-500">Newest backup</p>
          <p className="mt-1 font-display text-[19px] font-semibold tracking-tight text-stone-50">
            {backupAge(newest.day)}
            <span className="ml-2 text-[13px] font-medium tracking-normal text-stone-400">{backupLabel(newest.day)}</span>
          </p>
        </div>
        <span className="text-[12px] tabular-nums text-stone-500">{formatBytes(newest.bytes)}</span>
        <PillButton onClick={() => onRestore(newest)}>Restore</PillButton>
      </div>
      {older.length > 0 && (
        <ul className="mt-2">
          {older.map((b) => (
            <BackupRow key={b.day} b={b} onRestore={onRestore} />
          ))}
        </ul>
      )}
    </div>
  );
}

const FOLDERS = [
  { id: "data", icon: FolderOpen, title: "App data", body: "Library, settings and tools" },
  { id: "logs", icon: FileText, title: "Logs", body: "Attach these to a bug report" },
] as const;

function useRecoveryActions() {
  const notify = useRuforgeStore((s) => s.notify);
  const fail = (what: string, e: unknown) => {
    console.warn(`[RuForge] ${what} failed`, e);
    notify(typeof e === "string" ? e : `Couldn't ${what}`, "error");
  };

  const resetSettings = async () => {
    const ok = await askConfirm({
      title: "Reset all settings?",
      message: "Every setting goes back to how RuForge shipped, and the app restarts. Your library, playlists and downloads stay. Today's settings are kept as a backup you can restore below.",
      confirmLabel: "Reset and restart",
      tone: "danger",
    });
    if (!ok) return;
    await applySettingsAndReload(JSON.stringify(DEFAULT_SETTINGS)).catch((e) => fail("reset settings", e));
  };

  const restore = async (b: SettingsBackup) => {
    const ok = await askConfirm({
      title: "Restore this backup?",
      message: "Your settings are replaced with the saved copy and the app restarts. Your library and downloads stay.",
      item: { title: `Settings from ${backupLabel(b.day)}`, detail: formatBytes(b.bytes) },
      confirmLabel: "Restore and restart",
      tone: "danger",
    });
    if (!ok) return;
    try {
      const text = await invoke<string>("system_center_restore_settings", { day: b.day });
      await applySettingsAndReload(text);
    } catch (e) {
      fail("restore that backup", e);
    }
  };

  const repairTools = async () => {
    const ok = await askConfirm({
      title: "Repair download tools?",
      message: "RuForge downloads any of yt-dlp, FFmpeg or Deno that is missing. Tools that are already there are left alone.",
      confirmLabel: "Repair",
      tone: "accent",
    });
    if (ok) await installTools().catch((e) => fail("repair the tools", e));
  };

  return { resetSettings, restore, repairTools };
}

export function RecoveryTab() {
  const installing = useToolsInstallStore((s) => s.phase === "installing");
  const backups = useInvoked<SettingsBackup[]>("system_center_settings_backups");
  const { resetSettings, restore, repairTools } = useRecoveryActions();

  return (
    <div className="space-y-7">
      <section>
        <SectionLabel>Fix a problem</SectionLabel>
        <div className="grid grid-cols-2 gap-3">
          <FixCard
            title="Downloads stopped working"
            does="Repair puts back yt-dlp, FFmpeg or Deno if one went missing or got blocked."
            keeps="Every tool that already works."
          >
            <WideButton onClick={() => void repairTools()} disabled={installing}>
              {installing ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Wrench size={14} aria-hidden />}
              {installing ? "Repairing" : "Repair tools"}
            </WideButton>
          </FixCard>
          <FixCard
            title="Something feels off"
            does="Reset puts every setting back to how RuForge shipped, then restarts the app."
            keeps="Your library, playlists and downloads. Today's settings become a backup first."
          >
            <WideButton danger onClick={() => void resetSettings()}>
              <RotateCcw size={14} aria-hidden />
              Reset settings
            </WideButton>
          </FixCard>
        </div>
      </section>

      <section>
        <SectionLabel>Go back to earlier settings</SectionLabel>
        <BackupList backups={backups} onRestore={(b) => void restore(b)} />
      </section>

      <section>
        <SectionLabel>Folders</SectionLabel>
        <div className="grid grid-cols-2 gap-3">
          {FOLDERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => void openAppFolder(f.id)}
              className="group flex items-center gap-3.5 rounded-2xl bg-[color:var(--rf-field)] px-4 py-3.5 text-left transition-[background-color,transform] duration-150 hover:bg-[color:var(--rf-field-hover)] active:scale-[0.98]"
            >
              <f.icon size={18} className="shrink-0 text-stone-400 transition-colors group-hover:text-stone-200" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium text-stone-100">{f.title}</span>
                <span className="block text-[11.5px] text-stone-500">{f.body}</span>
              </span>
              <ArrowUpRight size={15} className="text-stone-500 transition-colors group-hover:text-stone-200" aria-hidden />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
