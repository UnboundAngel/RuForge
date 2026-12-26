import { useEffect, useMemo, useState } from "react";
import { emit } from "@tauri-apps/api/event";
import { openExternalUrl } from "@/lib/openExternal";
import { ArrowUpRight, Loader2, RefreshCw, FileText } from "@/components/icons/blade/icons";
import { bundledReleaseDate, compareVersions, pastReleases, whatsNewToShow,type ReleaseGroup } from "@/lib/releaseNotes";
import { loadDraftRelease } from "@/lib/releaseNotesPreview";
import { buildPostInstallPayload } from "@/updatePostInstall";
import { useUpdateCheckBusy } from "@/lib/updateCheckStatus";
import { parseWhatsNew } from "@/lib/whatsNew";
import { PillButton, SectionLabel } from "./SystemCenterParts";
import { UpdateStatus } from "./MyRuForgeTab";
import { PastReleaseCard, ReleaseLanes } from "./ReleaseNotesParts";
import { releaseDate, tally } from "./releaseFormat";
import { useSystemCenterStore } from "./systemCenterStore";
import { RELEASE_CHANNEL, REVISION, useAppVersion } from "./systemCenterData";

const PAST_PREVIEW = 4;

function WhatsNewButton() {
  const hide = useSystemCenterStore((s) => s.hide);
  return (
    <PillButton
      onClick={() => {
        hide();
        void emit("ruforge-open-whats-new");
      }}
    >
      <FileText size={14} />
      What's new
    </PillButton>
  );
}

/** Two balanced columns: what is installed on the left, whether that is current on the right. */
function InstalledCard() {
  const version = useAppVersion();
  const busy = useUpdateCheckBusy();
  return (
    <div className="flex items-center gap-6 rounded-[20px] bg-[color:var(--rf-field)] px-6 py-5">
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-black uppercase tracking-[0.16em] text-stone-500">Installed</p>
        <p className="mt-1.5 font-display text-[28px] font-bold leading-none tabular-nums tracking-tight text-stone-100">
          {version ? `v${version}` : "v..."}
        </p>
        <p className="mt-2 text-[12.5px] text-stone-500">
          {RELEASE_CHANNEL} channel, revision {REVISION}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-2.5">
        <UpdateStatus />
        <PillButton onClick={() => void emit("ruforge-check-updater")} disabled={busy}>
          {busy ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <RefreshCw size={13} aria-hidden />}
          {busy ? "Checking" : "Check for updates"}
        </PillButton>
      </div>
    </div>
  );
}

/** An unreleased version has no shipped notes yet, so DEV reads its release draft instead. */
function useCurrentNotes(version: string | null) {
  const [notes, setNotes] = useState(whatsNewToShow);
  useEffect(() => {
    if (!version || notes?.version === version) return;
    void loadDraftRelease().then((d) => {
      if (d?.version === version) setNotes(buildPostInstallPayload(d.version, d.body));
    });
  }, [version, notes?.version]);
  return notes;
}

/** The release this build shipped as, split into groups like the website; before its archive page exists the notes carry them. */
function useLatestRelease(version: string | null) {
  const latest = useCurrentNotes(version);
  return useMemo(() => {
    if (!latest) return null;
    const page = pastReleases().find((r) => r.version === latest.version);
    const additions = latest.additions?.map((i) => i.text) ?? [];
    const fixes = latest.fixes?.map((i) => i.text) ?? [];
    const fallback: ReleaseGroup = {
      headline: parseWhatsNew(latest.notes).headline || "This release",
      tag: "look",
      additions,
      fixes,
    };
    const groups = page?.groups.length ? page.groups : (latest.groups ?? (additions.length + fixes.length ? [fallback] : []));
    const counts = tally(page?.additions.length ?? additions.length, page?.fixes.length ?? fixes.length);
    const date = page?.date || bundledReleaseDate(latest.version);
    return {
      version: latest.version,
      notes: latest.notes,
      groups,
      dateLine: [date ? releaseDate(date) : "", counts].filter(Boolean).join(", "),
    };
  }, [latest]);
}

/** ReleaseList.astro's latest block: big version, a quiet "latest", the date and tally under it. */
function LatestRelease({ release }: { release: NonNullable<ReturnType<typeof useLatestRelease>> }) {
  return (
    <section>
      <div className="mb-6 flex items-end gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="release__heading">
            v{release.version}
            <span className="release__status">latest</span>
          </h3>
          {release.dateLine ? <p className="release__date">{release.dateLine}</p> : null}
        </div>
        <WhatsNewButton />
        <PillButton onClick={() => void openExternalUrl("https://ruforge.app/changelog")}>
          Changelog
          <ArrowUpRight size={13} aria-hidden />
        </PillButton>
      </div>
      {release.groups.length > 0 ? (
        <ReleaseLanes groups={release.groups} idPrefix="sc-latest" />
      ) : (
        <p className="text-[12.5px] leading-relaxed text-stone-400">
          {release.notes || "No notes came with this build. The full changelog has every release."}
        </p>
      )}
    </section>
  );
}

function EarlierVersions({ current }: { current: string | null }) {
  const [showAll, setShowAll] = useState(false);
  const releases = useMemo(
    () => pastReleases().filter((r) => !current || compareVersions(r.version, current) < 0),
    [current],
  );
  if (releases.length === 0) return null;
  const shown = showAll ? releases : releases.slice(0, PAST_PREVIEW);
  return (
    <section>
      <SectionLabel
        action={
          releases.length > PAST_PREVIEW ? (
            <PillButton onClick={() => setShowAll((v) => !v)}>
              {showAll ? "Show fewer" : `Show all ${releases.length}`}
            </PillButton>
          ) : null
        }
      >
        Earlier versions
      </SectionLabel>
      <div className="archive-list">
        {shown.map((r) => (
          <PastReleaseCard key={r.version} release={r} />
        ))}
      </div>
    </section>
  );
}

export function VersionTab() {
  const version = useAppVersion();
  const latest = useLatestRelease(version);
  return (
    <div className="rf-changelog space-y-9">
      <InstalledCard />
      {latest ? <LatestRelease release={latest} /> : null}
      <EarlierVersions current={latest?.version ?? version} />
    </div>
  );
}
