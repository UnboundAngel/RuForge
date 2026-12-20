import { useEffect, useState } from 'react';
import { ShieldCheck, Tag } from 'lucide-react';
import { SITE, MICROSOFT_STORE_DIRECT } from '../../lib/site';
import {
  type DetectedPlatform,
  detectPlatform,
  downloadCtaLabel,
  PLATFORM_LABELS,
} from '../../lib/detectPlatform';
import { virusTotalReportUrl, type LinuxDownloads } from '../../lib/downloadRelease';
import { GITHUB_MARK_PATH } from '../../lib/githubStars';
import { IconPillTooltip } from '../ui/icon-pill-tooltip';
import PlatformIcon from './PlatformIcon';
import DownloadHeroMark from './DownloadHeroMark';
import MicrosoftStoreIcon from './MicrosoftStoreIcon';

const virusTotalUrl = virusTotalReportUrl();

type DownloadOwlHeroProps = {
  version: string;
  onDownload: () => void;
  linux: LinuxDownloads;
  releaseNotesHref: string;
};

const CTA_CLASS =
  'relative z-10 flex items-center gap-2.5 rounded-full border border-rf-border bg-rf-surface/80 px-8 py-3 text-sm font-medium text-rf-text backdrop-blur-sm transition-all duration-150 hover:bg-rf-surface hover:scale-[1.03] active:scale-[0.97] focus:outline-none focus:ring-2 focus:ring-rf-accent/40 focus:ring-offset-2 focus:ring-offset-rf-bg disabled:opacity-40 disabled:pointer-events-none';

const SPLIT_HALF_CLASS =
  'flex items-center transition-colors duration-150 hover:bg-rf-surface focus:outline-none focus-visible:bg-rf-surface';

const META_LINK_CLASS =
  'inline-flex items-center gap-1.5 text-rf-text-muted/60 no-underline transition-colors duration-150 hover:text-rf-text';

function linuxFiles(linux: LinuxDownloads) {
  return [
    { asset: linux.deb, label: 'Download .deb', note: 'Debian, Ubuntu' },
    { asset: linux.appImage, label: 'Download AppImage', note: 'Most other distros' },
  ].filter((f) => f.asset);
}

function LinuxChoice({ linux, releaseNotesHref }: { linux: LinuxDownloads; releaseNotesHref: string }) {
  return (
    <>
      <div className="relative z-10 mt-8 flex flex-col items-center gap-3">
        {linuxFiles(linux).map(({ asset, label, note }) => (
          <a
            key={label}
            href={asset!.url}
            download={asset!.filename}
            className={`${CTA_CLASS} no-underline`}
          >
            <PlatformIcon icon="linux" size={18} />
            <span>{label}</span>
            <span className="text-xs text-rf-text-muted/60">{note}</span>
          </a>
        ))}
      </div>
      <p className="relative z-10 mt-3 max-w-xs text-center text-xs text-rf-text-muted/70">
        Linux is in beta and the files are not signed. Checksums are on the{' '}
        <a href={releaseNotesHref} className="rf-inline-link">release page</a>.
      </p>
    </>
  );
}

function WindowsSplitCta({ onDownload }: { onDownload: () => void }) {
  return (
    <div className="relative z-10 mt-8 flex items-center overflow-hidden rounded-full border border-rf-border bg-rf-surface/80 text-sm font-medium text-rf-text backdrop-blur-sm transition-transform duration-150 hover:scale-[1.03] has-[:active]:scale-[0.97]">
      <button type="button" className={`${SPLIT_HALF_CLASS} gap-2.5 py-3 pl-8 pr-6`} onClick={onDownload}>
        <PlatformIcon icon="windows" size={18} />
        <span>{downloadCtaLabel('windows')}</span>
      </button>
      <span aria-hidden="true" className="h-4 w-px shrink-0 bg-rf-text-muted/25" />
      <IconPillTooltip label="Get it on Microsoft Store" uppercase={false} className="flex self-stretch">
        <a
          href={MICROSOFT_STORE_DIRECT}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Get RuForge on Microsoft Store"
          className={`${SPLIT_HALF_CLASS} pl-4 pr-5 text-rf-text no-underline`}
        >
          <MicrosoftStoreIcon size={24} />
        </a>
      </IconPillTooltip>
    </div>
  );
}

function HeroMeta({ version }: { version: string }) {
  return (
    <div className="relative z-10 mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs">
      <a href="/changelog/" className={META_LINK_CLASS}>
        <Tag size={13} aria-hidden="true" />
        v{version}
      </a>
      {virusTotalUrl && (
        <a href={virusTotalUrl} target="_blank" rel="noopener noreferrer" className={META_LINK_CLASS}>
          <ShieldCheck size={13} aria-hidden="true" />
          Scanned on VirusTotal
        </a>
      )}
      <a href={SITE.github} target="_blank" rel="noopener noreferrer" className={META_LINK_CLASS}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d={GITHUB_MARK_PATH} />
        </svg>
        GitHub
      </a>
    </div>
  );
}

export default function DownloadOwlHero({
  version,
  onDownload,
  linux,
  releaseNotesHref,
}: DownloadOwlHeroProps) {
  const [platform, setPlatform] = useState<DetectedPlatform>('windows');
  const windowsReady = platform === 'windows';
  const hasLinuxFiles = Boolean(linux.deb || linux.appImage);
  const showLinux = platform === 'linux' && hasLinuxFiles;

  useEffect(() => {
    setPlatform(detectPlatform());
  }, []);

  return (
    <>
      <div className="relative z-10 flex items-center justify-center">
        <DownloadHeroMark
          onActivate={windowsReady ? onDownload : undefined}
        />
      </div>

      <h1 className="relative z-10 mt-6 text-center font-display text-5xl font-bold tracking-tight text-rf-text">
        {SITE.name}
      </h1>

      {showLinux ? (
        <LinuxChoice linux={linux} releaseNotesHref={releaseNotesHref} />
      ) : windowsReady ? (
        <WindowsSplitCta onDownload={onDownload} />
      ) : (
        <button type="button" className={`${CTA_CLASS} mt-8`} disabled aria-disabled>
          <PlatformIcon icon={platform === 'mac' ? 'apple' : platform === 'linux' ? 'linux' : 'windows'} size={18} />
          <span>{downloadCtaLabel(platform)}</span>
        </button>
      )}

      {!windowsReady && !showLinux && (
        <p className="relative z-10 mt-3 text-center text-xs text-rf-text-muted/70">
          {platform === 'linux'
            ? 'Linux is coming soon · actively testing'
            : `${PLATFORM_LABELS[platform]} is not available yet.`}
        </p>
      )}

      {hasLinuxFiles && (
        <p className="relative z-10 mt-3 text-center text-xs text-rf-text-muted/60">
          <button
            type="button"
            className="rf-inline-link"
            onClick={() => setPlatform(showLinux ? 'windows' : 'linux')}
          >
            {showLinux ? 'Get the Windows installer' : 'Linux (beta) downloads'}
          </button>
        </p>
      )}

      <HeroMeta version={version} />

      <p className="relative z-10 mt-3 whitespace-nowrap text-xs text-rf-text-muted/60">
        Still deciding?{' '}
        <a href="/compare/" className="rf-inline-link">
          Compare RuForge with other apps
        </a>
      </p>
    </>
  );
}
