import { emit } from "@tauri-apps/api/event";
import { DISCORD_PAGE, openDiscordInvite } from "@/lib/discordInvite";
import { openExternalUrl } from "@/lib/openExternal";
import { ArrowUpRight, CheckCircle2, Copy } from "lucide-react";
import { ReleaseNotesIcon } from "@/components/icons/ReleaseNotesIcon";
import { UpdateReadyIcon } from "@/components/icons/UpdateReadyIcon";
import { useAppLogo } from "@/lib/appLogo";
import { cn } from "@/lib/utils";
import { copyPlainText } from "@/lib/copyPlainText";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useUpdateAvailableStore } from "@/store/updateAvailableStore";
import { CopyRows, PillButton, PrimaryButton, SectionLabel } from "./SystemCenterParts";
import { useSystemCenterStore } from "./systemCenterStore";
import {
  BUILD_TYPE,
  RELEASE_CHANNEL,
  buildRows,
  detailsText,
  pcRows,
  useAppVersion,
  useInvoked,
  type DetailRow,
  type SystemCenterInfo,
} from "./systemCenterData";

const LINKS = [
  { label: "Website", url: "https://ruforge.app" },
  { label: "Docs", url: "https://ruforge.app/docs" },
  { label: "GitHub", url: "https://github.com/UnboundAngel/RuForge" },
  { label: "Discord", url: DISCORD_PAGE },
  { label: "Report a bug", url: "https://github.com/UnboundAngel/RuForge/issues/new" },
] as const;

export function UpdateStatus() {
  const version = useUpdateAvailableStore((s) => s.previewVersion ?? s.version);
  const openUpdate = useUpdateAvailableStore((s) => s.open);
  if (version) {
    return (
      <button
        type="button"
        onClick={openUpdate}
        className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[color:var(--accent)] hover:brightness-110"
      >
        <UpdateReadyIcon size={14} />
        v{version} is ready to install
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[12.5px] text-stone-400">
      <CheckCircle2 size={14} aria-hidden />
      Up to date
    </span>
  );
}

/**
 * The tile is always drawn, so while the logo is in flight its landing spot reads as a waiting
 * slot instead of a hole in the layout.
 */
function LogoDock() {
  const heroHidden = useSystemCenterStore((s) => s.heroHidden);
  const logo = useAppLogo();
  return (
    <div className="grid size-[124px] shrink-0 place-items-center rounded-[30px] bg-[color:var(--rf-surface-deep)]">
      <img
        src={logo}
        alt=""
        draggable={false}
        data-system-center-logo
        className={cn("size-[92px] select-none object-cover", heroHidden && "opacity-0")}
      />
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex min-w-0 flex-col-reverse">
      <dt className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-500">{label}</dt>
      <dd className="whitespace-nowrap font-display text-[19px] font-semibold tabular-nums tracking-tight text-stone-100">{value}</dd>
    </div>
  );
}

function Hero({ version, info }: { version: string | null; info: SystemCenterInfo | null }) {
  const hide = useSystemCenterStore((s) => s.hide);
  const libraryCount = useRuforgeStore((s) => s.entries.length);
  return (
    <section className="rounded-[22px] bg-[color:var(--rf-field)] p-5">
      <div className="flex items-center gap-6">
        <LogoDock />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-3">
            <p className="font-display text-[34px] font-bold leading-none tracking-tight text-stone-50">RuForge</p>
            <p className="text-[13px] tabular-nums text-stone-500">{version ? `v${version}` : "v..."}</p>
          </div>
          <p className="mt-2.5 text-[13px] leading-relaxed text-stone-400">
            YouTube and your own files, downloaded and played in one place
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            <PrimaryButton
              onClick={() => {
                hide();
                void emit("ruforge-open-whats-new");
              }}
            >
              <ReleaseNotesIcon size={15} />
              What's new
            </PrimaryButton>
            <UpdateStatus />
          </div>
        </div>
      </div>
      <dl className="mt-5 grid grid-cols-4 gap-4 rounded-2xl bg-[color:var(--rf-surface-deep)] px-5 py-4">
        <Stat value={libraryCount.toLocaleString()} label="Library items" />
        <Stat value={info ? info.launches.toLocaleString() : "-"} label="App launches" />
        <Stat value={RELEASE_CHANNEL} label="Channel" />
        <Stat value={BUILD_TYPE} label="Build" />
      </dl>
    </section>
  );
}

type CopyFn = (label: string, value: string) => void;

function DetailColumn({ title, rows, loaded, onCopy }: { title: string; rows: DetailRow[]; loaded: boolean; onCopy: CopyFn }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-[13px] font-semibold text-stone-100">{title}</p>
      <CopyRows rows={rows} loaded={loaded} onCopy={onCopy} />
    </div>
  );
}

function Links() {
  return (
    <footer>
      <div
        aria-hidden
        className="h-px bg-[linear-gradient(90deg,transparent_6%,rgb(255_255_255/0.13)_50%,transparent_94%)]"
      />
      <nav className="flex flex-wrap justify-center gap-x-8 gap-y-2 pt-5">
        {LINKS.map(({ label, url }) => (
          <button
            key={label}
            type="button"
            onClick={() => void (url === DISCORD_PAGE ? openDiscordInvite() : openExternalUrl(url))}
            className="group inline-flex items-center gap-1 text-[13px] font-medium text-stone-400 transition-colors duration-150 hover:text-stone-50"
          >
            {label}
            <ArrowUpRight
              size={13}
              aria-hidden
              className="text-stone-600 transition-[transform,color] duration-150 group-hover:-translate-y-px group-hover:translate-x-px group-hover:text-stone-300"
            />
          </button>
        ))}
      </nav>
    </footer>
  );
}

export function MyRuForgeTab() {
  const version = useAppVersion();
  const info = useInvoked<SystemCenterInfo>("system_center_info");
  const notify = useRuforgeStore((s) => s.notify);
  const build = buildRows(version, info);
  const pc = pcRows(info);

  const copy = async (text: string, what: string) => {
    const ok = await copyPlainText(text);
    notify(ok ? `Copied ${what}` : "Couldn't copy that", ok ? "info" : "error");
  };
  const copyRow: CopyFn = (label, value) => void copy(value, label);

  return (
    <div className="space-y-7">
      <Hero version={version} info={info} />

      <section>
        <SectionLabel
          action={
            <PillButton onClick={() => void copy(detailsText(build, pc), "your RuForge and PC details")}>
              <Copy size={13} aria-hidden />
              Copy all
            </PillButton>
          }
        >
          Details
        </SectionLabel>
        <div className="grid grid-cols-2 gap-x-8">
          <DetailColumn title="This build" rows={build} loaded={info != null} onCopy={copyRow} />
          <DetailColumn title="This computer" rows={pc} loaded={info != null} onCopy={copyRow} />
        </div>
      </section>

      <Links />
    </div>
  );
}
