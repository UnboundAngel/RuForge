import { useEffect, useState } from 'react';
import { SITE } from '../../lib/site';
import {
  type DetectedPlatform,
  detectPlatform,
  downloadCtaLabel,
  PLATFORM_LABELS,
} from '../../lib/detectPlatform';
import type { LinuxDownloads } from '../../lib/downloadRelease';
import PlatformIcon from './PlatformIcon';
import DownloadHeroMark from './DownloadHeroMark';

type DownloadOwlHeroProps = {
  version: string;
  onDownload: () => void;
  linux: LinuxDownloads;
  releaseNotesHref: string;
};

const CTA_CLASS =
  'relative z-10 flex items-center gap-2.5 rounded-full border border-rf-border bg-rf-surface/80 px-8 py-3 text-sm font-medium text-rf-text backdrop-blur-sm transition-all duration-150 hover:bg-rf-surface hover:scale-[1.03] active:scale-[0.97] focus:outline-none focus:ring-2 focus:ring-rf-accent/40 focus:ring-offset-2 focus:ring-offset-rf-bg disabled:opacity-40 disabled:pointer-events-none';

function LinuxChoice({ linux, releaseNotesHref }: { linux: LinuxDownloads; releaseNotesHref: string }) {
  const files = [
    { asset: linux.deb, label: 'Download .deb', note: 'Debian, Ubuntu' },
    { asset: linux.appImage, label: 'Download AppImage', note: 'Most other distros' },
  ].filter((f) => f.asset);

  if (!files.length) {
    return (
      <p className="relative z-10 mt-8 text-center text-sm text-rf-text-muted/70">
        Linux (beta) is coming soon.
      </p>
    );
  }
  return (
    <>
      <div className="relative z-10 mt-8 flex flex-col items-center gap-3">
        {files.map(({ asset, label, note }) => (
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

function HeroPlatformIcon({ platform }: { platform: DetectedPlatform }) {
  const icon = platform === 'mac' ? 'apple' : platform === 'linux' ? 'linux' : 'windows';
  return <PlatformIcon icon={icon} size={18} />;
}

export default function DownloadOwlHero({
  version,
  onDownload,
  linux,
  releaseNotesHref,
}: DownloadOwlHeroProps) {
  const [platform, setPlatform] = useState<DetectedPlatform>('windows');
  const windowsReady = platform === 'windows';

  useEffect(() => {
    setPlatform(detectPlatform());
  }, []);

  const showLinux = platform === 'linux';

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
      ) : (
        <button
          type="button"
          className={`${CTA_CLASS} mt-8`}
          onClick={windowsReady ? onDownload : undefined}
          disabled={!windowsReady}
          aria-disabled={!windowsReady}
        >
          <HeroPlatformIcon platform={platform} />
          <span>{downloadCtaLabel(platform)}</span>
        </button>
      )}

      {!windowsReady && !showLinux && (
        <p className="relative z-10 mt-3 text-center text-xs text-rf-text-muted/70">
          {PLATFORM_LABELS[platform]} is not available yet.
        </p>
      )}

      <p className="relative z-10 mt-3 text-center text-xs text-rf-text-muted/60">
        <button
          type="button"
          className="rf-inline-link"
          onClick={() => setPlatform(showLinux ? 'windows' : 'linux')}
        >
          {showLinux ? 'Get the Windows installer' : 'Linux (beta) downloads'}
        </button>
      </p>

      <p className="relative z-10 mt-4 text-xs text-rf-text-muted/50">
        v{version}
      </p>

      <p className="relative z-10 mt-6 text-xs text-rf-text-muted/40">
        <a
          href={SITE.github}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-4 transition-opacity hover:opacity-80"
        >
          View releases on GitHub
        </a>
      </p>

      <p className="relative z-10 mt-3 text-xs text-rf-text-muted/60">
        Still deciding?{' '}
        <a href="/compare/"className="rf-inline-link">
          See how RuForge compares to other apps
        </a>
      </p>
    </>
  );
}
